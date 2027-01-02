import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Gmail } from '../main/gmail.js';
import { signIn, AuthError, SCOPE } from '../main/auth.js';
import { Store } from '../main/store.js';

const realFetch = globalThis.fetch;
const reply = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
function mock(t, handler) {
  const calls = [];
  globalThis.fetch = async (url, o = {}) => { calls.push({ url: String(url), ...o }); return handler(String(url), o, calls.length); };
  t.after(() => { globalThis.fetch = realFetch; });
  return calls;
}
const fresh = () => new Gmail({ id: 'i', secret: 's' }, { access: 'A', refresh: 'R', expires: Date.now() + 1e7 });

test('lists every page and limits old mail to received, unstarred, unprotected', async t => {
  const calls = mock(t, u => reply(u.includes('pageToken=p2') ? { messages: [{ id: '2', threadId: 't2' }] } : { messages: [{ id: '1', threadId: 't1' }], nextPageToken: 'p2' }));
  const r = await fresh().listOlderThan(1700000000999, true, ['bank.com']);
  assert.deepEqual(r.map(x => x.id), ['1', '2']);
  const q = new URL(calls[0].url).searchParams.get('q');
  for (const part of ['before:1700000000 ', 'in:inbox', '-is:starred', '-in:sent', '-in:drafts', '-in:trash', '-from:bank.com']) assert.ok(q.includes(part), part);
  assert.ok(!q.includes('after:'), 'no lower date limit');
});

test('waits and retries when Gmail limits requests', async t => {
  const calls = mock(t, (u, o, n) => n === 1 ? reply('{"error":{"message":"rateLimitExceeded"}}', 429) : reply({ emailAddress: 'a@b.c' }));
  assert.equal(await fresh().profile(), 'a@b.c');
  assert.equal(calls.length, 2);
});

test('refreshes an expired token once for parallel calls', async t => {
  const calls = mock(t, u => u.includes('oauth2') ? reply({ access_token: 'NEW', expires_in: 3600 }) : reply({ emailAddress: 'x' }));
  const g = fresh(); g.tokens.expires = 0;
  await Promise.all([g.profile(), g.profile(), g.profile()]);
  assert.equal(calls.filter(c => c.url.includes('oauth2')).length, 1);
  assert.equal(calls.at(-1).headers.authorization, 'Bearer NEW');
});

test('a revoked sign-in asks the user to reconnect', async t => {
  mock(t, () => reply({ error: 'invalid_grant' }, 400));
  const g = fresh(); g.tokens.expires = 0;
  await assert.rejects(g.profile(), AuthError);
});

test('creates missing labels and trashes through batchModify only', async t => {
  const calls = mock(t, (u, o) => u.endsWith('/labels') && o.method === 'GET' ? reply({ labels: [{ id: 'L0', name: 'Mailstorm' }] }) : u.endsWith('/labels') ? reply({ id: 'L1' }) : new Response(null, { status: 204 }));
  const g = fresh(), l = await g.ensureLabels(['Mailstorm/OTP']);
  assert.equal(l['Mailstorm/OTP'], 'L1');
  await g.modify(['1'], ['TRASH', 'L1'], ['INBOX']);
  assert.ok(calls.at(-1).url.endsWith('/messages/batchModify'));
  assert.deepEqual(JSON.parse(calls.at(-1).body), { ids: ['1'], addLabelIds: ['TRASH', 'L1'], removeLabelIds: ['INBOX'] });
});

test('sign-in rejects a wrong state and completes with the right one', async t => {
  const calls = mock(t, () => reply({ access_token: 'A', refresh_token: 'R', expires_in: 3600, scope: SCOPE }));
  let url;
  const s = signIn({ id: 'i', secret: 's' }, u => { url = new URL(u); });
  while (!url) await new Promise(r => setTimeout(r, 5));
  const back = url.searchParams.get('redirect_uri');
  assert.equal(url.searchParams.get('scope'), SCOPE);
  assert.equal((await realFetch(`${back}/?state=wrong&code=c`)).status, 404);
  assert.equal(calls.length, 0);
  await realFetch(`${back}/?state=${url.searchParams.get('state')}&code=c`);
  assert.equal((await s.result).refresh, 'R');
  assert.ok(calls[0].body.get('code_verifier'));
});

test('a malformed request during sign-in does not crash the app', async t => {
  mock(t, () => reply({}));
  let url;
  const s = signIn({ id: 'i', secret: 's' }, u => { url = new URL(u); });
  s.result.catch(() => {});
  while (!url) await new Promise(r => setTimeout(r, 5));
  const answer = await new Promise((ok, no) => {
    const c = net.connect(new URL(url.searchParams.get('redirect_uri')).port, '127.0.0.1', () => c.write('GET // HTTP/1.1\r\nHost: x\r\n\r\n'));
    c.once('data', d => { c.destroy(); ok(String(d)); }).on('error', no);
  });
  assert.match(answer, /^HTTP\/1.1 404/);
  s.cancel();
});

test('store survives a restart and sets an unreadable file aside', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-')), f = path.join(dir, 'x.dat');
  const crypt = { encryptString: s => Buffer.from(s).map(b => b ^ 7), decryptString: b => Buffer.from(b.map(x => x ^ 7)).toString() };
  const a = new Store(f, crypt); a.data.lastAuto = 5; a.save();
  assert.equal(new Store(f, crypt).data.lastAuto, 5);
  fs.writeFileSync(f, 'junk');
  assert.equal(new Store(f, crypt).data.lastAuto, 0);
  assert.equal(fs.readdirSync(dir).length, 1);
  fs.rmSync(dir, { recursive: true });
});
