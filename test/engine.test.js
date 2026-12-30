import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, defaultSettings, DAY } from '../main/rules.js';
import { makePlan, applyPlan, undoRun, isDue } from '../main/engine.js';
import { emails } from '../training/data.js';
import { FakeMail, demoMessages } from '../main/demo.js';
import { parseClientFile } from '../main/auth.js';

const now = Date.UTC(2026, 11, 27, 12);
const U = ['CATEGORY_UPDATES'], P = ['CATEGORY_PROMOTIONS'], H = ['CATEGORY_PERSONAL'];
const cases = [
  ['otp', 'HDFC <alerts@hdfcbank.net>', 'OTP for your transaction', U],
  ['otp', 'X <noreply@x.com>', 'Login to X', U, '482913 is your X code'],
  ['otp', 'X <noreply@x.com>', 'Your verification code', P],
  ['keep', 'HDFC <alerts@hdfcbank.net>', 'You spent Rs 500', U, 'Never share your OTP with anyone.'],
  ['keep', 'Google <no-reply@accounts.google.com>', 'Security alert: new sign-in', U],
  ['food', 'Zomato <noreply@zomato.com>', 'Your Zomato order from Biryani Blues', U],
  ['food', 'Swiggy <no-reply@mailers.swiggy.in>', 'Order confirmed', U],
  ['promo', 'Zomato <offers@zomato.com>', 'Hungry? 50% off tonight', P],
  ['promo', 'Zomato <offers@zomato.com>', 'Your next order: 50% off', P],
  ['shopping', 'Amazon <auto-confirm@amazon.in>', 'Ordered: "USB cable"', U],
  ['shopping', 'Amazon <shipment-tracking@amazon.in>', 'Your package was delivered', U],
  ['shopping', 'Shop <orders@shop.com>', 'Thank you for your purchase!', U],
  ['keep', 'Zerodha <noreply@zerodha.net>', 'Order executed: buy order for 10 shares', U],
  ['keep', 'Airline <noreply@indigo.in>', 'Your booking confirmation: DEL to BOM', U],
  ['reminder', 'Airtel <billing@airtel.in>', 'Reminder: bill due on Friday', U],
  ['reminder', 'Clinic <noreply@clinic.in>', 'Upcoming appointment', P],
  ['promo', 'Shop <news@shop.com>', 'Reminder: 40% off ends tonight', P],
  ['promo', 'Brand <hi@brand.com>', 'New arrivals', P],
  ['keep', 'Bank <statements@bank.com>', 'Your account statement', U],
  ['keep', 'Neha <neha@gmail.com>', 'Reminder: your order for the party', H],
  ['keep', 'Neha <neha@gmail.com>', 'The OTP code you asked for', []],
];
test('classification', () => {
  for (const [want, from, subject, labels, snippet] of cases) {
    const bulk = !(labels === H || !labels.length);
    assert.equal(classify({ from, subject, labels, snippet, bulk }), want, subject);
  }
});

test('trained model sorts every dummy email correctly', () => {
  for (const split of ['train', 'dev', 'test']) for (const m of emails(split, 20, 4242)) assert.equal(classify(m), m.category, `${m.subject} | ${m.snippet}`);
});

const mk = (id, category, age, extra = {}) => {
  const base = {
    promo: ['a@shop.com', 'New arrivals', P], otp: ['noreply@x.com', 'Your verification code', U],
    reminder: ['noreply@x.com', 'Reminder: call', U], food: ['noreply@zomato.com', 'Your order is confirmed', U],
    shopping: ['noreply@amazon.in', 'Your order is confirmed', U], person: ['neha@gmail.com', 'hi', H], spam: ['s@s.com', 'win', []],
  }[category];
  return { id, from: base[0], subject: base[1], bulk: category !== 'person', date: now - age * DAY, labels: [category === 'spam' ? 'SPAM' : 'INBOX', ...base[2]], ...extra };
};
const fresh = () => ({ cache: {}, keepIds: [], history: [] });
const ids = l => l.map(x => x.id).sort();

test('retention boundaries', async () => {
  const mail = new FakeMail([
    mk('promo', 'promo', 0.01), mk('spam', 'spam', 1), mk('food', 'food', 0.1),
    mk('otp6', 'otp', 6.9), mk('otp7', 'otp', 7.1), mk('rem6', 'reminder', 6.9), mk('rem7', 'reminder', 7.1),
    mk('shop29', 'shopping', 29.9), mk('shop31', 'shopping', 30.1), mk('per89', 'person', 89.9), mk('per91', 'person', 90.1),
  ]);
  const plan = await makePlan(mail, fresh(), defaultSettings(), now);
  assert.deepEqual(ids(plan.due), ['food', 'otp7', 'per91', 'promo', 'rem7', 'shop31', 'spam']);
  assert.deepEqual(ids(plan.waiting), ['otp6', 'rem6', 'shop29']);
  assert.equal(plan.kept, 1);
});

test('starred mail is never touched, even if starred after the scan', async () => {
  const mail = new FakeMail([
    mk('old', 'person', 200, { labels: ['INBOX', 'STARRED'] }), mk('oldreply', 'person', 200, { threadId: 'old' }),
    mk('promo', 'promo', 5, { labels: ['STARRED', ...P] }), mk('late', 'promo', 5),
  ]);
  const d = fresh(), plan = await makePlan(mail, d, defaultSettings(), now);
  assert.deepEqual(ids(plan.due), ['late']);
  mail.box.get('late').labels.push('STARRED');
  await applyPlan(mail, d, plan, { now });
  assert.ok([...mail.box.values()].every(m => !m.labels.includes('TRASH')));
});

test('protected senders and disabled rules are respected', async () => {
  const mail = new FakeMail([mk('a', 'promo', 5), mk('b', 'otp', 20), mk('c', 'person', 200), mk('n', 'person', 5)]);
  const s = defaultSettings();
  s.keepSenders = ['shop.com', 'neha@gmail.com']; s.rules.otp.on = false;
  assert.equal((await makePlan(mail, fresh(), s, now)).due.length, 0);
});

test('clean labels and trashes, undo restores exactly and is remembered', async () => {
  const mail = new FakeMail(demoMessages(now)), d = fresh(), s = defaultSettings();
  const before = new Map([...mail.box].map(([k, m]) => [k, [...m.labels].sort()]));
  const plan = await makePlan(mail, d, s, now), skipped = plan.due[0].id;
  const run = await applyPlan(mail, d, plan, { now, skip: [skipped] });
  const trashed = [...mail.box.values()].filter(m => m.labels.includes('TRASH'));
  assert.equal(trashed.length, plan.due.length - 1);
  assert.ok(trashed.every(m => m.labels.some(l => l.startsWith('Mailstorm/')) && !m.labels.includes('INBOX')));
  assert.equal((await makePlan(mail, d, s, now)).due.length, 0);
  await undoRun(mail, d, run.id);
  for (const [k, m] of mail.box) assert.deepEqual([...m.labels].sort(), before.get(k));
  assert.equal((await makePlan(mail, d, s, now)).due.length, 0, 'undone mail stays');
  await assert.rejects(undoRun(mail, d, run.id));
});

test('interrupted cleanup can still be undone', async () => {
  const mail = new FakeMail([mk('a', 'promo', 5), mk('b', 'otp', 20)]), d = fresh();
  const plan = await makePlan(mail, d, defaultSettings(), now), real = mail.modify;
  let n = 0;
  mail.modify = function (...a) { if (++n === 2) throw new Error('offline'); return real.apply(this, a); };
  await assert.rejects(applyPlan(mail, d, plan, { now }));
  mail.modify = real;
  await undoRun(mail, d, d.history[0].id);
  assert.ok([...mail.box.values()].every(m => !m.labels.includes('TRASH') && m.labels.includes('INBOX')));
});

test('daily schedule catches up after downtime', () => {
  const s = { auto: true, hour: 9 }, at = (d, h) => new Date(2026, 11, d, h);
  assert.equal(isDue({ ...s, auto: false }, 0, at(27, 12)), false);
  assert.equal(isDue(s, +at(27, 9), at(27, 12)), false);
  assert.equal(isDue(s, +at(26, 9), at(27, 8)), false);
  assert.equal(isDue(s, +at(26, 9), at(27, 9)), true);
  assert.equal(isDue(s, +at(20, 9), at(27, 7)), true);
});

test('key file errors are clear', () => {
  assert.throws(() => parseClientFile('x'), /not valid JSON/);
  assert.throws(() => parseClientFile('{"web":{}}'), /Desktop app/);
  assert.deepEqual(parseClientFile('{"installed":{"client_id":"a","client_secret":"b"}}'), { id: 'a', secret: 'b' });
});

test('clears everything before 90 days, back to the first email, without opening it all', async () => {
  const mail = new FakeMail([...Array.from({ length: 30000 }, (_, i) => mk(`old${i}`, i % 2 ? 'promo' : 'person', 90.1 + i * .27, i % 5 ? {} : { labels: [] })), mk('new', 'person', 89), mk('star', 'person', 8000, { labels: ['STARRED'] })]);
  const d = fresh(), real = mail.getMeta;
  let opened = 0;
  mail.getMeta = function (id) { opened++; return real.call(this, id); };
  const plan = await makePlan(mail, d, defaultSettings(), now);
  assert.equal(plan.due.length, 30000);
  assert.ok(plan.due.every(x => x.category === 'old'));
  assert.ok(opened <= 101);
  await applyPlan(mail, d, plan, { now });
  assert.deepEqual([...mail.box.values()].filter(m => !m.labels.includes('TRASH')).map(m => m.id), ['new', 'star']);
});
