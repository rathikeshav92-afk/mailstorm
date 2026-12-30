import { syncTags } from './tags.js';
import { CATEGORIES, DAY, RULES_VERSION, classify, dueAt, isKeptSender } from './rules.js';

const UNDO_WINDOW = 29 * DAY; // Gmail empties Trash after 30 days

/**
 * Works out what a cleanup would do. Moves nothing; it only adds the user's own tags to matching mail.
 * `data` is per-account state: { cache, samples, keepIds, history }.
 * What has been read is kept in `data` as it arrives, so a scan that is stopped or fails carries on from there.
 * After `signal` aborts, the plan covers what was sorted so far and counts the rest as `unsorted`.
 */
export async function makePlan(mail, data, settings, now = Date.now(), onProgress = () => {}, tags = [], { signal, save = () => {} } = {}) {
  const old = settings.rules.old;
  const cutoff = now - (old.on ? old.days : 90) * DAY;
  const keepIds = new Set(data.keepIds);
  const starred = await mail.starredThreads();
  const tagged = await syncTags(mail, data, tags);
  const free = r => !starred.has(r.threadId) && !keepIds.has(r.id) && !tagged.has(r.id);

  const due = [], waiting = [];
  let kept = 0;

  if (settings.rules.spam.on) {
    for (const r of await mail.listSpam()) if (free(r)) due.push({ ...r, category: 'spam', inbox: false });
  }

  if (old.on) {
    // Protected senders are excluded in the query, as these messages are never opened one by one.
    for (const inbox of [true, false]) {
      for (const r of await mail.listOlderThan(cutoff, inbox, settings.keepSenders)) if (free(r)) due.push({ ...r, category: 'old', inbox });
    }
  }

  const recent = await mail.listSince(cutoff);
  const known = id => { const m = data.cache[id]; return m?.v === RULES_VERSION ? m : null; };

  // Spam and old mail are listed by id only. Details of the first few are fetched so they can be reviewed.
  const had = data.samples || {}, samples = data.samples = {}, work = [];
  for (const c of ['spam', 'old']) for (const d of due.filter(d => d.category === c).slice(0, 100)) had[d.id] ? samples[d.id] = had[d.id] : work.push({ id: d.id, sample: true });
  for (const r of recent) if (!known(r.id)) work.push(r);

  const total = due.length + recent.length;
  let left = work.length, saved = Date.now();
  const report = () => onProgress({ done: total - left, total, left: mail.timeFor?.(left) });
  report();
  const reading = pool(work, 8, async w => {
    if (signal?.aborted) return;
    const m = await mail.getMeta(w.id);
    if (signal?.aborted) return;
    if (m && w.sample) samples[w.id] = { from: m.from, subject: m.subject, date: m.date };
    else if (m) data.cache[w.id] = { v: RULES_VERSION, category: classify(m), from: m.from, subject: m.subject, date: m.date, inbox: m.labels.includes('INBOX') };
    else w.gone = true;
    left--;
    if (Date.now() - saved > 20000) { saved = Date.now(); save(); }
    report();
  });
  // Stopping does not wait for requests that are still on their way.
  try { await Promise.race([reading, ...(signal ? [new Promise(ok => { signal.aborted ? ok() : signal.addEventListener('abort', ok, { once: true }); })] : [])]); }
  catch (e) { save(); throw e; }

  for (const d of due) Object.assign(d, samples[d.id]);
  const cache = {};
  let unsorted = 0;
  for (const r of recent) {
    const m = known(r.id);
    if (!m) { if (!r.gone) unsorted++; continue; }
    cache[r.id] = m;
    const { v, ...rest } = m;
    const at = free(r) && !isKeptSender(m.from, settings.keepSenders) ? dueAt(m.category, m.date, settings) : Infinity;
    const item = { ...r, ...rest, due: at };
    if (at <= now) due.push(item);
    else if (at < Infinity) waiting.push(item);
    else kept++;
  }
  data.cache = cache;
  return { at: now, scanned: due.length + waiting.length + kept, due, waiting, kept, unsorted };
}

/** Labels and trashes the planned mail. `skip` holds ids the user chose to keep. */
export async function applyPlan(mail, data, plan, { skip = [], auto = false, now = Date.now(), save = () => {}, onProgress = () => {} } = {}) {
  data.keepIds = [...new Set([...data.keepIds, ...skip])];
  const keep = new Set(data.keepIds);
  const starred = await mail.starredThreads(); // may have changed since the scan
  const items = plan.due.filter(d => !keep.has(d.id) && !starred.has(d.threadId));
  const run = { id: `${now}`, at: now, auto, counts: {}, groups: [], undone: false };
  if (!items.length) return run;

  const labels = await mail.ensureLabels([...new Set(items.map(i => CATEGORIES[i.category].label))]);
  const groups = Map.groupBy(items, i => `${i.category}|${i.inbox}`);
  data.history = data.history.filter(h => now - h.at < UNDO_WINDOW);
  data.history.unshift(run);

  let done = 0;
  for (const [key, list] of groups) {
    const [category, inbox] = key.split('|');
    const label = labels[CATEGORIES[category].label];
    const remove = category === 'spam' ? ['SPAM'] : inbox === 'true' ? ['INBOX'] : [];
    for (let i = 0; i < list.length; i += 1000) {
      const ids = list.slice(i, i + 1000).map(x => x.id);
      // Recorded before the call, so an interrupted cleanup can still be undone.
      run.groups.push({ ids, add: ['TRASH', label], remove });
      run.counts[category] = (run.counts[category] || 0) + ids.length;
      save();
      await mail.modify(ids, ['TRASH', label], remove);
      for (const id of ids) delete data.cache[id];
      done += ids.length;
      onProgress({ done, total: items.length });
    }
  }
  save();
  return run;
}

export async function undoRun(mail, data, runId, save = () => {}) {
  const run = data.history.find(h => h.id === runId);
  if (!run || run.undone) throw new Error('That cleanup can no longer be undone.');
  // Remember the choice first, or the next cleanup would trash the same mail again.
  data.keepIds = [...new Set([...data.keepIds, ...run.groups.flatMap(g => g.ids)])];
  save();
  for (const g of run.groups) await mail.modify(g.ids, g.remove, g.add);
  run.undone = true;
  save();
  return run;
}

/** True when today's automatic cleanup is owed, including after the PC was off. */
export function isDue(settings, lastAuto, now = new Date()) {
  if (!settings.auto) return false;
  const slot = new Date(now);
  slot.setHours(settings.hour, 0, 0, 0);
  if (slot > now) slot.setDate(slot.getDate() - 1);
  return (lastAuto || 0) < slot.getTime();
}

export async function pool(list, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => {
    try { while (i < list.length) await fn(list[i++]); } catch (e) { i = list.length; throw e; } // one failure stops the rest
  }));
}
