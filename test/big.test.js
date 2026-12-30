// A 15,000-email inbox against a stand-in for Gmail that enforces Google's real speed limit, on a sped-up clock.
import test from 'node:test';
import assert from 'node:assert/strict';
const lib = process.env.MAILSTORM_LIB || '../main';
const { createCore, blank, newAccount } = await import(`${lib}/core.js`);

const DAY = 86400000, SPEED = 200, real = { now: Date.now, set: globalThis.setTimeout, fetch: globalThis.fetch };
const COST = u => u.includes('batchModify') ? 50 : /\/messages\/\w+\?/.test(u) ? 20 : 5;

function world(t, recent, old) {
  const t0 = real.now();
  Date.now = () => t0 + (real.now() - t0) * SPEED;
  globalThis.setTimeout = (f, ms = 0, ...a) => real.set(f, ms / SPEED, ...a);
  t.after(() => { Date.now = real.now; globalThis.setTimeout = real.set; globalThis.fetch = real.fetch; });
  const w = { refused: 0, opened: new Map(), down: false, trashed: new Set() }, used = [];
  let sum = 0;
  const day = i => t0 - (i < recent ? 1 + i / recent * 88 : 91 + (i - recent) * .3) * DAY;
  const all = Array.from({ length: recent + old }, (_, i) => ({ id: `m${i}`, threadId: `t${i}` }));
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
  globalThis.fetch = async (url, o = {}) => {
    const u = String(url);
    await new Promise(r => setTimeout(r, 120));
    if (w.down) throw new TypeError('offline');
    while (used.length && used[0][0] < Date.now() - 60000) sum -= used.shift()[1];
    used.push([Date.now(), COST(u)]); sum += COST(u); // refused requests count too
    if (sum > 6000) { w.refused++; return json({ error: { message: 'User-rate limit exceeded', errors: [{ reason: 'userRateLimitExceeded' }] } }, 403); }
    if (u.includes('batchModify')) { for (const id of JSON.parse(o.body).ids) w.trashed.add(id); return new Response(null, { status: 204 }); }
    if (u.endsWith('/labels')) return json(o.method === 'POST' ? { id: 'L' + JSON.parse(o.body).name } : { labels: [] });
    const one = u.match(/\/messages\/m(\d+)\?/);
    if (one) {
      const i = +one[1]; w.opened.set(i, (w.opened.get(i) || 0) + 1);
      return json({ threadId: `t${i}`, labelIds: ['INBOX', i % 3 ? 'CATEGORY_PROMOTIONS' : 'CATEGORY_PERSONAL'], internalDate: String(day(i)), snippet: '', payload: { headers: i % 3 ? [{ name: 'From', value: 'Shop <news@shop.example>' }, { name: 'Subject', value: 'Sale: 50% off, last chance' }, { name: 'List-Unsubscribe', value: 'x' }] : [{ name: 'From', value: 'Neha <neha@mail.example>' }, { name: 'Subject', value: 'Lunch?' }] } });
    }
    const p = new URL(u).searchParams, q = p.get('q'), from = +(p.get('pageToken') || 0);
    const list = (q.includes('after:') ? all.slice(0, recent) : q.includes('before:') && !q.includes('-in:inbox') ? all.slice(recent) : []).filter(m => !w.trashed.has(m.id));
    return json({ messages: list.slice(from, from + 500), ...(from + 500 < list.length && { nextPageToken: String(from + 500) }) });
  };
  w.store = { data: { ...blank(), client: { id: 'i', secret: 's' }, accounts: [newAccount('big@test.example', { access: 'A', refresh: 'R', expires: Date.now() + 1e9 })], active: 'big@test.example' }, saves: 0, save() { this.saves++; this.disk = JSON.stringify(this.data); } };
  w.events = [];
  w.core = createCore(w.store, { version: 't', send: (type, d) => { if (type === 'scan') { w.events.push(d); w.on?.(d); } }, notify() {} });
  return w;
}
const RECENT = Number(process.env.RECENT || 3000), OLD = 15200 - RECENT;

test('sorts and cleans a 15,000-email inbox within Google\'s limit', { timeout: 200000 }, async t => {
  const w = world(t, RECENT, OLD), start = Date.now();
  const r = await w.core.call('scan');
  t.diagnostic(`${RECENT} recent + ${OLD} older: ${((Date.now() - start) / 60000).toFixed(1)} minutes, ${w.refused} refused, ${r.error || 'finished'}`);
  assert.equal(r.error, undefined);
  assert.equal(r.value.scanned, 15200);
  assert.equal(r.value.unsorted, 0);
  assert.equal(r.value.counts.old ?? 0, OLD);
  assert.equal(r.value.counts.promo, RECENT - Math.ceil(RECENT / 3));
  assert.ok(w.refused < 20, `${w.refused} refused`);
  const shares = w.events.filter(e => e.share !== undefined);
  assert.ok(shares.every((e, i) => !i || e.share >= shares[i - 1].share), 'the bar never goes back');
  assert.equal(shares.at(-1).total, 15200);
  const c = await w.core.call('clean', { skip: [], skipCategories: [] });
  assert.equal(c.value.total, OLD + r.value.counts.promo);
  assert.equal(w.trashed.size, c.value.total);
});

test('a scan cut off by the internet keeps its progress, even after a restart', { timeout: 60000 }, async t => {
  const w = world(t, 1500, 13700);
  w.on = e => { if (e.left && e.left < 200000) w.down = true; };
  const r = await w.core.call('scan');
  assert.match(r.error, /Could not reach Gmail/);
  const read = w.opened.size;
  assert.ok(read > 500);
  w.on = null; w.down = false;
  Object.assign(w.store.data, JSON.parse(w.store.disk)); // what a restart would load
  const again = await w.core.call('scan');
  assert.equal(again.value.scanned, 15200);
  const twice = [...w.opened.values()].filter(x => x > 1).length;
  assert.ok(twice <= 8, `${twice} read twice`);
});

test('stopping early gives what is sorted, leaves the rest alone, and carries on next time', { timeout: 60000 }, async t => {
  const w = world(t, 1500, 13700);
  w.on = e => { if (e.left && e.left < 200000) w.core.call('stopScan'); };
  const r = (await w.core.call('scan')).value;
  assert.ok(r.unsorted > 500 && r.unsorted < 1000, `${r.unsorted}`);
  assert.equal(r.scanned + r.unsorted, 15200);
  await w.core.call('clean', { skip: [], skipCategories: [] });
  const left = 15200 - w.trashed.size;
  assert.ok([...w.trashed].every(id => +id.slice(1) >= 1500 || w.opened.has(+id.slice(1))), 'nothing unread was moved');
  w.on = null;
  const next = (await w.core.call('scan')).value;
  assert.equal(next.unsorted, 0);
  assert.equal(next.scanned, left);
});
