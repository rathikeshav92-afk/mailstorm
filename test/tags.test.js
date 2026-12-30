import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTag, syncTags, termQuery } from '../main/tags.js';
import { makePlan, applyPlan, undoRun } from '../main/engine.js';
import { defaultSettings, DAY } from '../main/rules.js';
import { FakeMail } from '../main/demo.js';
import { Gmail } from '../main/gmail.js';

const now = Date.UTC(2026, 11, 28), fresh = () => ({ cache: {}, keepIds: [], history: [] });
const msg = (id, subject, age, extra = {}) => ({ id, from: 'Shop <offers@shop.com>', subject, snippet: '', bulk: true, date: now - age * DAY, labels: ['INBOX', 'CATEGORY_PROMOTIONS'], ...extra });
const tags = [{ name: 'College', terms: ['exam', 'admit card'] }];

test('tags matching mail of any age and never cleans it', async () => {
  const mail = new FakeMail([msg('new', 'Exam offer', 1), msg('ancient', 'Your ADMIT CARD', 4000), msg('body', 'Hello', 200, { snippet: 'the exam is near' }), msg('other', 'Sale', 1), msg('otherold', 'Hi', 500), msg('spam', 'exam cheats', 2, { labels: ['SPAM'] })]);
  const d = fresh(), plan = await makePlan(mail, d, defaultSettings(), now, () => {}, tags);
  assert.deepEqual(plan.due.map(x => x.id).sort(), ['other', 'otherold', 'spam']);
  assert.equal(d.tagCounts.College, 3);
  const run = await applyPlan(mail, d, plan, { now });
  for (const id of ['new', 'ancient', 'body']) assert.ok(mail.box.get(id).labels.includes('College') && mail.box.get(id).labels.includes('INBOX'));
  await undoRun(mail, d, run.id);
  assert.ok(mail.box.get('new').labels.includes('College'));
});

test('new mail is tagged on the next scan and nothing is labelled twice', async () => {
  const mail = new FakeMail([msg('a', 'exam', 1)]), d = fresh(), real = mail.modify, sent = [];
  mail.modify = function (ids, ...r) { sent.push(...ids); return real.call(this, ids, ...r); };
  await syncTags(mail, d, tags);
  mail.box.set('b', { ...msg('b', 'exam 2', 0), threadId: 'b' });
  await syncTags(mail, d, tags);
  assert.deepEqual(sent, ['a', 'b']);
});

test('a removed tag stops protecting', async () => {
  const mail = new FakeMail([msg('a', 'exam', 200)]), d = fresh();
  assert.equal((await makePlan(mail, d, defaultSettings(), now, () => {}, tags)).due.length, 0);
  assert.equal((await makePlan(mail, d, defaultSettings(), now)).due.length, 1);
});

test('tag input is cleaned and checked', () => {
  assert.deepEqual(checkTag({ name: '  My  College ', terms: [' Exam', 'exam', '', '"Admit  Card"'] }), { name: 'My College', terms: ['exam', 'admit card'] });
  for (const name of ['', 'Inbox', 'TRASH', 'Mailstorm/OTP', 'a/b']) assert.throws(() => checkTag({ name, terms: ['x1'] }), undefined, name);
  assert.throws(() => checkTag({ name: 'A', terms: [' ', ''] }), /at least one/);
  assert.throws(() => checkTag({ name: 'A', terms: ['-'] }), /cannot be searched/);
});

test('terms cannot act as Gmail operators', () => {
  assert.equal(termQuery(['exam', 'admit card', 'from:me', '-paid', 'परीक्षा1']), '{exam "admit card" "from:me" "-paid" "परीक्षा1"}'.replace('"परीक्षा1"', /^[\p{L}\p{N}]+$/u.test('परीक्षा1') ? 'परीक्षा1' : '"परीक्षा1"'));
});

test('Gmail reuses a label whatever its case, and searches received mail only', async t => {
  const real = globalThis.fetch, calls = [];
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (u, o) => { calls.push([o.method, new URL(u)]); return new Response(JSON.stringify(String(u).endsWith('/labels') ? { labels: [{ id: 'L9', name: 'college' }] } : { messages: [] })); };
  const g = new Gmail({}, { access: 'a', expires: Date.now() + 1e7 });
  assert.deepEqual(await g.ensureLabels(['College']), { College: 'L9' });
  await g.search(['exam']); await g.listLabel('L9');
  assert.ok(calls.every(c => c[0] === 'GET'));
  assert.equal(calls[1][1].searchParams.get('q'), '{exam} -in:sent -in:drafts -in:chats -in:spam -in:trash');
  assert.equal(calls[2][1].searchParams.get('labelIds'), 'L9');
});
