// Runs the shared core inside the phone app. `Native` is the small Java side: storage, network, browser sign-in.
import { createCore, blank } from '../main/core.js';
import { authUrl, exchange } from '../main/oauth.js';

// Slightly older phone browsers lack these.
Map.groupBy ??= (list, fn) => { const m = new Map(); let i = 0; for (const x of list) { const k = fn(x, i++); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return m; };
Array.prototype.with ??= function (i, v) { const a = [...this]; a[i < 0 ? a.length + i : i] = v; return a; };
document.documentElement.classList.add('phone');

const N = window.Native, waiting = new Map(), listeners = [];
let next = 1;
const ask = start => new Promise((ok, no) => { const id = next++; waiting.set(id, { ok, no }); start(id); });
window.nativeReply = (id, ok, value) => { const w = waiting.get(id); waiting.delete(id); ok ? w?.ok(value) : w?.no(new Error(value)); };
window.nativeInsets = (top, bottom) => { const s = document.documentElement.style; s.setProperty('--top', `${top}px`); s.setProperty('--bottom', `${bottom}px`); dispatchEvent(new Event('resize')); };

// Google is called from Java, which keeps web page rules out of the way. Java only allows Google's two addresses.
globalThis.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
  const form = body instanceof URLSearchParams;
  const h = form ? { ...headers, 'content-type': 'application/x-www-form-urlencoded' } : headers;
  const r = JSON.parse(await ask(id => N.http(id, method, String(url), JSON.stringify(h), body == null ? '' : String(body))));
  return new Response([204, 205, 304].includes(r.status) ? null : r.body, { status: r.status });
};

const store = { data: blank(), save() { if (!N.save(JSON.stringify(store.data))) throw new Error('This phone could not save. Check that it has free space.'); } };
try { const text = N.load(); if (text) store.data = { ...store.data, ...JSON.parse(text) }; } catch (e) { console.error(e); }
if (!store.data.client) store.data.client = JSON.parse(N.key() || 'null');

const b64 = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const send = (type, data) => { for (const f of listeners) f({ type, ...data }); };

const core = createCore(store, {
  version: N.version(), phone: true, send,
  notify: () => {}, // the screen is open whenever a cleanup runs, and shows the result itself
  open: url => N.open(url),
  pickKey: () => { throw new Error('This copy of Mailstorm was built without a Google key.'); },
  cancelSignIn: () => N.cancelSignIn(),
  async signIn(client) {
    const state = random(24), verifier = random(48);
    const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const redirect = `http://127.0.0.1:${await ask(id => N.listen(id, state))}`;
    const back = ask(id => N.awaitSignIn(id));
    N.open(authUrl(client, { redirect, state, challenge }));
    const code = new URLSearchParams(await back).get('code');
    if (!code) throw new Error('Google sign-in was cancelled.');
    return exchange(client, code, verifier, redirect);
  },
});

let signing = null;
window.mailstorm = {
  phone: true,
  async call(name, arg) {
    if (name === 'connect') {
      // Coming back without finishing and pressing Connect again starts afresh.
      if (signing) { await core.call('cancelConnect'); await signing; }
      const p = this.run(name, arg); signing = p.catch(() => {}).finally(() => { signing = null; });
      return p;
    }
    return this.run(name, arg);
  },
  async run(name, arg) {
    N.awake(true);
    try { const r = await core.call(name, arg); if (r.error) throw new Error(r.error); return r.value; } finally { if (!core.isBusy()) N.awake(false); }
  },
  on: fn => listeners.push(fn),
};

// Daily cleaning catches up when the app is open and today's time has passed.
const tick = async () => { if (document.hidden || core.isBusy()) return; try { N.awake(true); await core.tick(); } finally { if (!core.isBusy()) N.awake(false); } };
setTimeout(tick, 4000); setInterval(tick, 10 * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tick, 1500); });
