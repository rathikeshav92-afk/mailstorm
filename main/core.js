// Everything Mailstorm does, apart from the window it is shown in. The PC and phone apps both run this.
import { CATEGORIES, defaultSettings } from './rules.js';
import { makePlan, applyPlan, undoRun, isDue } from './engine.js';
import { checkTag, syncTags } from './tags.js';
import { Gmail, Pace } from './gmail.js';
import { AuthError, parseClientFile } from './oauth.js';
import { FakeMail, demoMessages } from './demo.js';

const GUIDE = 'https://console.cloud.google.com/apis/library/gmail.googleapis.com';
const PRIVACY = 'https://rathikeshav92-afk.github.io/mailstorm/privacy.html';
export const blank = () => ({ client: null, accounts: [], active: null, tags: [], settings: defaultSettings(), lastAuto: 0, reviewed: false });
export const newAccount = (email, tokens) => ({ email, tokens, cache: {}, keepIds: [], history: [], reviewed: false, lastAuto: 0 });

function checkSettings(s) {
  const int = (v, lo, hi) => { v = Math.round(Number(v)); if (!(v >= lo && v <= hi)) throw new Error(`Choose a number from ${lo} to ${hi}.`); return v; };
  return {
    rules: Object.fromEntries(Object.keys(CATEGORIES).map(k => [k, { on: Boolean(s.rules[k].on), days: k === 'spam' ? 0 : int(s.rules[k].days, k === 'old' ? 30 : 0, k === 'old' ? 3650 : 365) }])),
    auto: Boolean(s.auto), hour: int(s.hour, 0, 23), startWithWindows: Boolean(s.startWithWindows),
    keepSenders: [...new Set(s.keepSenders.map(x => String(x).trim().toLowerCase().replace(/^@/, '')).filter(x => /^[\w.+-]+(@[\w.-]+)?$/.test(x) && x.includes('.')))],
  };
}

/**
 * `store` has { data, save }. `host` is the device: { version, send, notify, open, signIn, pickKey }
 * and optionally { phone, show, cancelSignIn, startAtLogin, awake }.
 */
export function createCore(store, host) {
  let demo = null, busy = null, plans = new Map(), lastError = null, stop = null;
  const paces = new Map(), told = new Set(), send = host.send;
  const db = () => demo ? demo.data : store.data;
  const save = () => { if (!demo) store.save(); };

  function mailFor(account) {
    if (demo) return demo.mail[account.email];
    if (!paces.has(account.email)) paces.set(account.email, new Pace());
    return new Gmail(store.data.client, account.tokens, t => { account.tokens = t; store.save(); }, paces.get(account.email));
  }

  function publicState() {
    const d = db();
    return {
      version: host.version, phone: Boolean(host.phone), demo: Boolean(demo), hasKey: Boolean(store.data.client), busy, lastError, active: d.active, reviewed: d.accounts.some(a => a.reviewed), settings: d.settings,
      accounts: d.accounts.map(a => a.email),
      tags: d.tags.map(t => ({ ...t, count: chosen().reduce((n, a) => n + (a.tagCounts?.[t.name] || 0), 0) })),
      history: d.accounts.flatMap(a => a.history.map(({ id, at, auto, counts, undone }) => ({ id, at, auto, counts, undone, account: a.email }))).sort((a, b) => b.at - a.at),
    };
  }
  /** The inbox chosen in the switcher, or every inbox when none is chosen. */
  const chosen = () => { const d = db(); return d.active ? d.accounts.filter(a => a.email === d.active) : d.accounts; };
  const pushState = () => send('state', { state: publicState() });

  async function exclusive(name, fn) {
    if (busy) throw new Error('Mailstorm is already working. Wait for it to finish.');
    busy = name;
    host.awake?.(true);
    try { const r = await fn(); lastError = null; return r; }
    catch (e) { lastError = e.message; throw e; }
    finally { busy = null; host.awake?.(false); pushState(); }
  }

  async function scan(accounts = chosen()) {
    const d = db(), out = { items: [], counts: {}, waiting: {}, kept: 0, scanned: 0, unsorted: 0 };
    if (!accounts.length) throw new Error('Connect a Gmail account first.');
    plans = new Map();
    stop = new AbortController();
    let sent = 0;
    for (const [at, a] of accounts.entries()) {
      // The share covers every inbox in this scan, so the bar never runs backwards.
      const where = { account: a.email, inbox: at + 1, of: accounts.length };
      send('scan', { ...where, counting: true });
      const plan = await makePlan(mailFor(a), a, d.settings, Date.now(), p => {
        if (Date.now() - sent > 60 || p.done === p.total) { sent = Date.now(); send('scan', { ...where, done: p.done, total: p.total, left: p.left, share: (at + (p.total ? p.done / p.total : 1)) / accounts.length }); }
      }, d.tags, { signal: stop.signal, save });
      plans.set(a.email, plan);
      for (const i of plan.due) {
        out.counts[i.category] = (out.counts[i.category] || 0) + 1;
        if (i.from !== undefined) out.items.push({ id: i.id, category: i.category, from: i.from, subject: i.subject, date: i.date, account: a.email });
      }
      for (const i of plan.waiting) out.waiting[i.category] = (out.waiting[i.category] || 0) + 1;
      out.kept += plan.kept; out.scanned += plan.scanned; out.unsorted += plan.unsorted;
    }
    save();
    return out;
  }

  async function clean({ skip = [], skipCategories = [], auto = false, accounts = chosen() } = {}) {
    const counts = {};
    for (const a of accounts) {
      const plan = plans.get(a.email);
      if (!plan) continue;
      const due = plan.due.filter(i => !skipCategories.includes(i.category));
      const run = await applyPlan(mailFor(a), a, { ...plan, due }, { skip, auto, save, onProgress: p => send('clean', p) });
      for (const [k, v] of Object.entries(run.counts)) counts[k] = (counts[k] || 0) + v;
      if (!auto) Object.assign(a, { reviewed: true, lastAuto: Date.now() });
    }
    plans = new Map();
    save();
    return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
  }

  async function tick() {
    const d = store.data;
    if (demo || busy) return;
    let total = 0;
    const counts = {};
    // One inbox failing must not stop the others.
    for (const a of d.accounts.filter(a => a.reviewed && isDue(d.settings, a.lastAuto))) {
      if (demo || busy) break;
      try {
        const r = await exclusive('auto', async () => { await scan([a]); return clean({ auto: true, accounts: [a] }); });
        a.lastAuto = Date.now();
        store.save();
        total += r.total;
        for (const [k, v] of Object.entries(r.counts)) counts[k] = (counts[k] || 0) + v;
      } catch (e) {
        // Offline is retried on the next tick. A lost sign-in needs the user.
        if (e instanceof AuthError && !told.has(a.email)) { told.add(a.email); host.notify(`${a.email} was signed out by Google. Connect it again to keep cleaning.`); }
      }
    }
    if (total) { send('auto', { counts, total }); host.notify(`${total} emails moved to Trash. You can undo this in History.`); }
  }

  const api = {
    state: () => publicState(),
    async connect() {
      if (demo) throw new Error('Leave the demo first.');
      if (!store.data.client) {
        const text = await host.pickKey();
        if (!text) return null;
        store.data.client = parseClientFile(text);
        store.save();
      }
      return exclusive('connect', async () => {
        const tokens = await host.signIn(store.data.client);
        const email = await new Gmail(store.data.client, tokens).profile();
        const known = store.data.accounts.find(a => a.email === email);
        if (known) known.tokens = tokens; else store.data.accounts.push(newAccount(email, tokens));
        told.delete(email);
        store.data.active = email;
        plans = new Map();
        store.save();
        host.show?.();
        return email;
      });
    },
    cancelConnect: () => host.cancelSignIn?.(),
    forgetKey() { store.data.client = null; store.save(); pushState(); },
    disconnect(email) {
      if (busy) throw new Error('Wait for the current task to finish.');
      store.data.accounts = store.data.accounts.filter(a => a.email !== email);
      if (store.data.active === email) store.data.active = null;
      plans = new Map(); store.save(); pushState();
    },
    select(email) {
      if (busy) throw new Error('Wait for the current task to finish.');
      const d = db();
      if (email !== null && !d.accounts.some(a => a.email === email)) throw new Error('That account is no longer connected.');
      d.active = email; plans = new Map(); save(); pushState();
    },
    demo(on) {
      if (busy) throw new Error('Wait for the current task to finish.');
      plans = new Map();
      const names = ['personal@demo.example', 'work@demo.example'];
      demo = on ? { data: { ...blank(), accounts: names.map(n => newAccount(n, null)), active: names[0] }, mail: { [names[0]]: new FakeMail(demoMessages(), 45), [names[1]]: new FakeMail(demoMessages(Date.now(), 99, 2), 45) } } : null;
      pushState();
    },
    scan: () => exclusive('scan', () => scan()),
    /** Ends a scan early. It still returns everything sorted so far, and the next scan carries on. */
    stopScan() { if (busy === 'scan') stop?.abort(); },
    clean: o => exclusive('clean', () => clean({ skip: o.skip.map(String), skipCategories: o.skipCategories.map(String) })),
    undo: ({ account, id }) => exclusive('undo', async () => {
      const a = db().accounts.find(x => x.email === account);
      if (!a) throw new Error('That account is no longer connected.');
      await undoRun(mailFor(a), a, id, save);
      plans = new Map();
    }),
    settings(s) {
      const d = db(), next = checkSettings(s);
      if (next.auto && !d.accounts.some(a => a.reviewed)) throw new Error('Review and run one cleanup yourself first. Then daily cleaning can start.');
      if (next.auto && !d.settings.auto) for (const a of d.accounts) a.lastAuto = Date.now();
      if (!demo) host.startAtLogin?.(next.startWithWindows, d.settings.startWithWindows);
      d.settings = next;
      plans = new Map();
      save(); pushState();
    },
    saveTag: input => {
      const tag = checkTag(input);
      if (!db().accounts.length) throw new Error('Connect a Gmail account first.');
      return exclusive('tag', async () => {
        const d = db(), at = d.tags.findIndex(t => t.name.toLowerCase() === tag.name.toLowerCase());
        if (at < 0 && d.tags.length >= 50) throw new Error('You can have up to 50 tags.');
        // Saved first: if tagging is interrupted, the next scan finishes it.
        d.tags = at < 0 ? [...d.tags, tag] : d.tags.with(at, { ...tag, name: d.tags[at].name });
        plans = new Map(); save();
        for (const a of d.accounts) await syncTags(mailFor(a), a, d.tags);
        save();
        return chosen().reduce((n, a) => n + (a.tagCounts[d.tags.at(at)?.name ?? tag.name] || 0), 0);
      });
    },
    removeTag(name) {
      if (busy) throw new Error('Wait for the current task to finish.');
      const d = db();
      d.tags = d.tags.filter(t => t.name !== name); plans = new Map(); save(); pushState();
    },
    guide: () => host.open(GUIDE),
    privacy: () => host.open(PRIVACY),
  };

  return {
    tick,
    isBusy: () => Boolean(busy),
    /** Runs one command from the screen. Errors come back as text to show. */
    async call(name, arg) {
      if (!Object.hasOwn(api, name)) return { error: 'Not allowed.' };
      try { return { value: await api[name](arg) }; } catch (err) { return { error: err.message }; }
    },
  };
}
