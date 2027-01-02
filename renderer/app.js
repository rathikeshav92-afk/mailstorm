import gsap from 'gsap';
import { Scene, BANDS, COLORS } from './scene.js';

const api = window.mailstorm, $ = s => document.querySelector(s);
// Full effects were asked for, so this is an in-app choice and not taken from Windows.
const reduced = localStorage.getItem('effects') === 'less';
const phone = Boolean(api.phone);
const NAMES = { promo: 'Promotions', food: 'Food orders', shopping: 'Shopping orders', otp: 'OTP codes', reminder: 'Reminders', spam: 'Spam', old: 'Older mail' };
const NOTES = { promo: 'Offers, sales and marketing', food: 'Zomato, Swiggy, Blinkit and similar', shopping: 'Confirmations, shipping and delivery', otp: 'One-time passwords and login codes', reminder: 'Bills, events and renewals', spam: 'Everything Gmail puts in Spam', old: 'Everything before this, back to your first email, unless starred' };
const n = x => x.toLocaleString('en-IN');
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

let state, plan = null, mode = '', view = 'storm', skip = new Set(), off = new Set(), filter = 'all', last = null;

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.includes('-') || k === 'for' ? e.setAttribute(k, v) : e[k] = v;
  e.append(...kids.filter(k => k != null));
  return e;
}
const button = (text, onclick, cls = 'go') => el('button', { className: cls, onclick }, el('span', { textContent: text }));

let scene;
try { scene = new Scene($('#sky'), reduced); }
catch (e) { console.error(e); scene = new Proxy({}, { get: (_, k) => k === 'collapse' ? w => w : k === 'anchor' ? i => [innerWidth * .72, 130 + i * 70] : () => {} }); }


// ---------- messages ----------
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  gsap.fromTo(t, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'expo.out' });
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
}
async function call(name, arg) {
  try { return await api.call(name, arg); } catch (e) { toast(e.message); throw e; }
}
const quiet = fn => (...a) => Promise.resolve(fn(...a)).catch(() => {});

// ---------- headline: letters blow in by width, weight and position ----------
function headline(text) {
  const h = $('#headline');
  if (h.ariaLabel === text) return;
  h.ariaLabel = text;
  h.replaceChildren(...text.split(' ').flatMap(w => [el('span', { className: 'w', ariaHidden: 'true' }, ...[...w].map(c => el('span', { className: 'c', textContent: c }))), ' ']));
  if (reduced) return;
  gsap.fromTo(h.querySelectorAll('.c'),
    { x: () => gsap.utils.random(60, 260), y: () => gsap.utils.random(-120, 90), rotation: () => gsap.utils.random(-70, 70), opacity: 0, filter: 'blur(8px)', fontVariationSettings: '"wdth" 50, "wght" 200' },
    { x: 0, y: 0, rotation: 0, opacity: 1, filter: 'blur(0px)', fontVariationSettings: '"wdth" 100, "wght" 800', duration: 1.1, ease: 'expo.out', stagger: { each: .014, from: 'end' } });
}
function say(title, detail, ...actions) {
  headline(title);
  $('#detail').textContent = detail;
  $('#live').textContent = `${title} ${detail}`;
  $('#actions').replaceChildren(...actions);
  if (!reduced) gsap.fromTo(['#detail', ...actions], { y: 22, clipPath: 'inset(0 0 100% 0)' }, { y: 0, clipPath: 'inset(-40% -10% -60% -10%)', duration: .8, ease: 'expo.out', stagger: .07, delay: .2, clearProps: 'clipPath,transform' });
}

// ---------- scan progress and rescan ----------
const shown = { v: 0 };
let scannedOnce = false;
/** `share` runs from 0 to 1. Without it the emails are still being counted, so there is no percentage yet. */
function progress(share) {
  const bar = $('#progress .track'), counting = share === undefined;
  $('#progress').classList.toggle('counting', counting);
  const paint = () => {
    if (counting) $('#progress .seen').textContent = '';
    const p = Math.floor(shown.v * 100 + 1e-6);
    $('#progress i').style.transform = counting ? '' : `scaleX(${shown.v})`;
    $('#progress .pct').textContent = counting ? '' : `${p}%`;
    $('#rescan span').textContent = counting ? 'Scanning' : `Scanning ${p}%`;
    counting ? bar.removeAttribute('aria-valuenow') : bar.setAttribute('aria-valuenow', p);
  };
  gsap.killTweensOf(shown);
  if (counting) { shown.v = 0; paint(); }
  else gsap.to(shown, { v: Math.max(share, shown.v), duration: reduced ? 0 : .35, ease: 'power2.out', onUpdate: paint, onComplete: paint });
}
function showRescan() {
  const b = $('#rescan'), scanning = mode === 'scanning';
  b.hidden = !state.accounts.length;
  b.disabled = scanning || mode === 'cleaning';
  b.classList.toggle('on', scanning);
  if (!scanning) b.querySelector('span').textContent = scannedOnce ? 'Rescan' : 'Scan';
}

function setMode(m) {
  mode = m;
  $('#progress').hidden = m !== 'scanning';
  if (m !== 'scanning') gsap.killTweensOf(shown);
  showRescan();
  if (m !== 'ready') hideBands();
  if (m === 'welcome') {
    scene.calm();
    say('Calm the storm in your inbox.', 'Mailstorm sorts your Gmail, then sweeps promotions, spam, old codes and order mail into Trash every day.', button('Connect Gmail', connect), button('Try the demo', quiet(() => call('demo', true)), 'plain'), button('Privacy policy', quiet(() => call('privacy')), 'plain'));
  } else if (m === 'idle') {
    scene.calm();
    say(state.demo ? 'See what a storm looks like.' : 'Ready when you are.', state.demo ? 'This is a made-up inbox. No real mail is connected or changed.' : 'A scan never moves mail. You see everything before it goes.', button('Scan inbox', scan));
  } else if (m === 'scanning') {
    scene.gather();
    say('Gathering your mail.', 'Counting your emails.');
    progress();
  } else if (m === 'ready') {
    const total = goTotal(), rest = plan.unsorted, more = rest ? ` ${n(rest)} are not sorted yet, and stay where they are.` : '', again = rest ? 'Carry on scanning' : 'Rescan';
    if (!sum(plan.counts)) {
      scene.calm();
      return say(rest ? 'Nothing to clean yet.' : 'Nothing to clean.', `${n(plan.scanned)} emails checked. ${n(sum(plan.waiting))} are waiting for their day.${more}`, button(again, scan));
    }
    scene.sorted(plan.counts);
    say(`${n(total)} emails can go.`, `${n(plan.kept)} stay. ${n(sum(plan.waiting))} are too recent and will wait. Starred and tagged mail is never touched.${more}`, button(`Move ${n(total)} to Trash`, clean), button('Review first', () => go('review'), 'plain'), button(again, scan, 'plain'));
    $('#actions .go').disabled = !total;
    showBands();
  } else if (m === 'cleaning') {
    say('Hold on tight.', 'Moving mail to Trash.');
  } else if (m === 'clean') {
    const auto = state.settings.auto;
    say('Clear skies.', `${n(last.total)} emails are in Trash. Gmail keeps them for 30 days, and you can undo this in History.`,
      auto ? button('Rescan', scan) : button('Clean every day', quiet(async () => { await saveSettings({ auto: true }); setMode('clean'); toast(`Daily cleaning is on, at ${hour(state.settings.hour)}.${phone ? ' It runs when you open Mailstorm after that time.' : state.settings.startWithWindows ? "" : " Turn on Start with Windows in Rules so it also runs after a restart."}`); })), button('See history', () => go('history'), 'plain'));
  }
}

// ---------- actions ----------
const scan = quiet(async () => {
  if (mode === 'scanning' || mode === 'cleaning') return;
  // A rescan keeps the choices already made in Review.
  if (!plan) { skip.clear(); off.clear(); }
  const least = scannedOnce ? 1500 : 2800;
  plan = null; filter = 'all';
  await go('storm');
  setMode('scanning');
  try {
    const [r] = await Promise.all([call('scan'), new Promise(ok => setTimeout(ok, reduced ? 0 : least))]);
    plan = r; scannedOnce = true;
    setMode('ready');
  } catch { setMode('idle'); }
});
const clean = quiet(async () => {
  if (mode !== 'ready') return;
  await go('storm');
  setMode('cleaning');
  try {
    last = await scene.collapse(call('clean', { skip: [...skip], skipCategories: [...off] }));
    plan = null;
    setMode('clean');
  } catch { scene.relax(); plan = null; setMode('idle'); }
});
function connect() { state.hasKey ? signIn() : go('setup'); }
const signIn = quiet(async () => {
  toast('Finish signing in with Google in your browser.');
  const email = await call('connect');
  if (email) { toast(`Connected ${email}.`); await go('storm'); setMode('idle'); }
});
const saveSettings = async patch => {
  try { await api.call('settings', { ...state.settings, ...patch }); }
  catch (e) { toast(e.message); renderRules(); throw e; }
  const matters = 'rules' in patch || 'keepSenders' in patch;
  if (matters) { plan = null; if (mode === 'ready') setMode('idle'); }
};

const goTotal = () => BANDS.reduce((t, k) => t + (off.has(k) ? 0 : (plan.counts[k] || 0)), 0) - plan.items.filter(i => skip.has(i.id) && !off.has(i.category)).length;

// ---------- band labels, pinned to the 3D funnel ----------
const labels = BANDS.map((k, i) => {
  const b = el('button', { className: 'band', hidden: true, onclick: () => { filter = k; go('review'); }, onmouseenter: () => scene.to({ focus: i }, 0), onmouseleave: () => scene.to({ focus: -1 }, 0) });
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  $('#bands').append(b); $('#leaders').append(p);
  return { k, b, p, t: { v: 0 } };
});
let bandsOn = false;
function showBands() {
  if (view !== 'storm') return;
  bandsOn = true;
  let i = 0;
  for (const l of labels) {
    const c = plan.counts[l.k];
    l.b.hidden = !c;
    if (!c) continue;
    const num = el('span', { className: 'count' }), o = { x: 0 };
    l.b.replaceChildren(num, NAMES[l.k]);
    num.textContent = n(c);
    gsap.killTweensOf(l.t);
    if (reduced) { l.t.v = 1; continue; }
    gsap.to(o, { x: c, duration: 1.4, delay: 1 + i * .09, ease: 'expo.out', onUpdate: () => { num.textContent = n(Math.round(o.x)); } });
    gsap.fromTo(l.t, { v: 0 }, { v: 1, duration: .9, delay: 1 + i++ * .09, ease: 'expo.out' });
  }
}
function hideBands() { bandsOn = false; for (const l of labels) { gsap.killTweensOf(l.t); gsap.to(l.t, { v: 0, duration: .3, onComplete: () => { l.b.hidden = true; } }); } }
scene.onFrame = () => {
  let prev = 0;
  labels.forEach((l, i) => {
    l.p.style.opacity = l.b.style.opacity = l.t.v;
    if (l.b.hidden || !l.t.v) return;
    const [x, y] = scene.anchor(i), w = l.b.offsetWidth, right = innerWidth - 24 - w;
    const bx = phone ? innerWidth - 10 - w : Math.min(right, Math.max(x + 50, innerWidth * .8)), by = Math.min(innerHeight - 56, Math.max(prev + (phone ? 32 : 44), y - (phone ? 13 : 20)));
    const mid = phone ? 13 : 19;
    prev = by;
    l.b.style.transform = `translate(${bx + (1 - l.t.v) * 60}px, ${by}px)`;
    const ex = x + (bx - x) * l.t.v;
    l.p.setAttribute('d', `M${x} ${y} L${x + (ex - x) * .45} ${by + mid} L${ex} ${by + mid}`);
  });
};
if (!scene.r) setInterval(() => scene.onFrame?.(), 100);

// ---------- views: the next section slides in and pushes the last one out ----------
const ORDER = ['storm', 'setup', 'review', 'tags', 'history', 'rules'];
// The change happens on the press itself; only the slide takes time. Another press mid-slide
// starts from wherever things are, so nothing is ignored and nothing waits in a queue.
let leaving = null;
async function go(to) {
  if (to === view) return;
  const dir = ORDER.indexOf(to) > ORDER.indexOf(view) ? 1 : -1, from = $('#' + view), next = $('#' + to);
  closeInboxes();
  scene.view(to === 'setup' ? 'review' : to);
  const navName = to === 'setup' ? 'storm' : to;
  document.querySelectorAll('#dock button').forEach(b => b.dataset.view === navName ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  markNav();
  if (view === 'storm') hideBands();
  render(to);
  const start = getComputedStyle(from).translate;
  leaving?.();
  for (const e of [from, next]) e.getAnimations().forEach(a => a.cancel());
  next.hidden = false; next.inert = false; view = to;
  if (reduced) from.hidden = true;
  else {
    const slide = (e, a, b) => e.animate([{ translate: a }, { translate: b }], { duration: 460, easing: 'cubic-bezier(.3, .7, .1, 1)', fill: 'backwards' });
    from.inert = true;
    leaving = () => { leaving = null; from.hidden = true; from.inert = false; };
    const mine = leaving, out = slide(from, start === 'none' ? '0px' : start, `${-dir * 100}vw`);
    slide(next, `${dir * 100}vw`, '0px');
    out.onfinish = () => { if (leaving === mine) mine(); };
  }
  if (to === 'storm' && mode === 'ready' && plan) setMode('ready');
}
function markNav() {
  const b = $('#dock [aria-current]'), D = reduced ? 0 : 1;
  gsap.to('#navmark', { ...(phone ? { x: b.offsetLeft, width: b.offsetWidth } : { y: b.offsetTop }), duration: .8 * D, ease: 'elastic.out(1,.8)' });
  if (D) gsap.fromTo('#navmark', phone ? { scaleX: 1.25, scaleY: .9 } : { scaleY: 1.35, scaleX: .86 }, { scaleY: 1, scaleX: 1, duration: .7, ease: 'elastic.out(1,.6)' });
}

// ---------- inbox switcher ----------
function closeInboxes() { const m = $('#inboxes'); if (m.hidden) return; m.hidden = true; $('#who').setAttribute('aria-expanded', 'false'); }
function openInboxes() {
  const m = $('#inboxes'), many = state.accounts.length > 1;
  const pick = (label, email) => { const b = el('button', { textContent: label, onclick: quiet(async () => { closeInboxes(); $('#who').focus(); if (email !== state.active) await call('select', email); }) }); if ((state.active ?? null) === email || (!many && email)) b.setAttribute('aria-current', 'true'); return b; };
  m.replaceChildren(...state.accounts.map(a => pick(a, a)), ...(many ? [pick('All inboxes', null)] : []),
    state.demo ? el('button', { className: 'more', textContent: 'Leave demo', onclick: quiet(() => { closeInboxes(); return call('demo', false); }) })
      : el('button', { className: 'more', textContent: 'Add another Gmail', onclick: () => { closeInboxes(); connect(); } }));
  m.hidden = false; $('#who').setAttribute('aria-expanded', 'true');
  if (!reduced) {
    gsap.fromTo(m, { clipPath: 'inset(0 0 100% 0)', rotationX: -40, transformPerspective: 700, transformOrigin: '50% 0' }, { clipPath: 'inset(0 -60px -60px -60px)', rotationX: 0, duration: .55, ease: 'expo.out' });
    gsap.from(m.children, { y: -14, opacity: 0, duration: .45, ease: 'expo.out', stagger: .04, delay: .05 });
  }
  m.querySelector('[aria-current], button').focus();
}
$('#who').onclick = () => $('#inboxes').hidden ? openInboxes() : closeInboxes();
addEventListener('pointerdown', e => { if (!$('#switch').contains(e.target)) closeInboxes(); });
$('#switch').addEventListener('keydown', e => {
  const all = [...$('#inboxes').children], i = all.indexOf(document.activeElement);
  if (e.key === 'Escape') { closeInboxes(); $('#who').focus(); }
  else if (!$('#inboxes').hidden && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); all.at((i + (e.key === 'ArrowDown' ? 1 : -1)) % all.length).focus(); }
});
$('#switch').addEventListener('focusout', e => { if (e.relatedTarget && !$('#switch').contains(e.relatedTarget)) closeInboxes(); });

const render = v => ({ review: renderReview, tags: renderTags, history: renderHistory, rules: renderRules, setup: renderSetup })[v]?.();

// ---------- review ----------
function renderReview() {
  const root = $('#review');
  if (!plan || !sum(plan.counts)) {
    return root.replaceChildren(el('div', { className: 'empty' }, el('h2', { textContent: 'Nothing to review yet' }), el('p', { textContent: 'Scan your inbox, and every email that would move to Trash is listed here first.' }), el('p', {}, state.accounts.length ? button('Scan inbox', scan) : button('Connect Gmail', connect))));
  }
  const rail = el('div', { className: 'rail' }), list = el('div', { id: 'list', tabIndex: 0, ariaLabel: 'Emails' }), foot = el('div', { className: 'foot' });
  const inner = el('div');
  list.append(inner);
  let items = [];
  const H = 60;
  const draw = () => {
    const a = Math.max(0, Math.floor(list.scrollTop / H) - 4), b = Math.min(items.length, a + Math.ceil((list.clientHeight || 700) / H) + 9);
    inner.replaceChildren(...items.slice(a, b).map((m, j) => {
      const kept = skip.has(m.id) || off.has(m.category), who = m.from.replace(/\s*<.*>$/, '').replace(/^"|"$/g, '') || m.from;
      const bar = el('i'); bar.style.background = COLORS[m.category];
      const r = el('div', { className: 'mail' + (kept ? ' kept' : ''), title: m.from }, bar,
        el('div', {}, el('strong', { textContent: who }), el('span', { textContent: m.subject || '(no subject)' })),
        el('time', { textContent: new Date(m.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(Date.now() - m.date > 3e10 && { month: undefined, day: undefined, year: 'numeric' }) }) }),
        el('button', { textContent: kept ? 'Kept' : 'Keep', disabled: off.has(m.category), ariaLabel: `${kept ? 'Kept' : 'Keep'}: ${m.subject}`, ariaPressed: String(kept), onclick: () => { skip.has(m.id) ? skip.delete(m.id) : skip.add(m.id); update(); } }));
      r.style.top = `${(a + j) * H}px`;
      return r;
    }));
  };
  const fill = () => {
    items = plan.items.filter(i => filter === 'all' || i.category === filter).sort((a, b) => b.date - a.date);
    inner.style.height = `${items.length * H}px`; list.scrollTop = 0;
  };
  const update = () => {
    rail.replaceChildren(...['all', ...BANDS.filter(k => plan.counts[k])].map(k => el('div', { className: (filter === k ? 'on ' : '') + (off.has(k) ? 'off' : '') },
      el('input', { type: 'checkbox', checked: k === 'all' ? !off.size : !off.has(k), ariaLabel: `Clean ${k === 'all' ? 'everything' : NAMES[k]}`, onchange: e => { const ks = k === 'all' ? BANDS : [k]; ks.forEach(x => e.target.checked ? off.delete(x) : off.add(x)); update(); } }),
      el('button', { onclick: () => { filter = k; fill(); update(); } }, k === 'all' ? 'Everything' : NAMES[k], el('b', { textContent: n(k === 'all' ? sum(plan.counts) : plan.counts[k]) })))));
    const t = goTotal(), b = button(`Move ${n(t)} to Trash`, clean);
    b.disabled = !t;
    const hidden = (filter === 'all' ? sum(plan.counts) : plan.counts[filter]) - items.length;
    foot.replaceChildren(el('p', { textContent: hidden > 0 ? `${n(hidden)} more spam or older emails are included but not listed.` : 'Kept emails are remembered and left alone from now on.' }), b);
    draw();
  };
  list.onscroll = draw;
  root.replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: 'What is about to go' }), el('p', { textContent: 'Untick a group to leave it this time, or keep single emails for good.' })), el('div', { className: 'split' }, rail, list), foot);
  fill(); update();
  new ResizeObserver(draw).observe(list);
}

// ---------- history ----------
function renderHistory() {
  const rows = state.history.filter(h => !state.active || h.account === state.active).map(h => el('div', { className: 'row' },
    el('div', {}, el('strong', { textContent: `${n(sum(h.counts))} emails${h.undone ? ', put back' : ' moved to Trash'}` }),
      el('small', { textContent: `${new Date(h.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}, ${h.auto ? 'daily cleanup' : 'by you'}${state.active || state.accounts.length < 2 ? '' : ', ' + h.account}. ${BANDS.filter(k => h.counts[k]).map(k => `${NAMES[k]} ${n(h.counts[k])}`).join(', ')}` })),
    h.undone ? null : el('button', { className: 'plain', textContent: 'Undo', onclick: quiet(async e => {
      e.target.disabled = true; e.target.textContent = 'Putting back';
      try { await call('undo', { account: h.account, id: h.id }); toast('Put back. These emails will be left alone from now on.'); plan = null; setMode('idle'); } finally { renderHistory(); }
    }) })));
  $('#history').replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: 'History' }), el('p', { textContent: 'Each cleanup can be undone for 29 days. After that, Gmail empties it from Trash.' })),
    el('div', { className: 'scroll pad' }, ...(rows.length ? rows : [el('p', { textContent: 'No cleanups yet.' })])));
}

// ---------- tags ----------
const draft = { name: '', terms: '', busy: false };
function renderTags() {
  const root = $('#tags'), had = root.contains(document.activeElement) && document.activeElement.id;
  const field = (id, label, hint, placeholder) => {
    const i = el('input', { type: 'text', id, placeholder, value: draft[id === 'tagname' ? 'name' : 'terms'], spellcheck: false, disabled: draft.busy, oninput: e => { draft[id === 'tagname' ? 'name' : 'terms'] = e.target.value; label2(); }, onkeydown: e => { if (e.key === 'Enter') save(); } });
    return el('div', { className: 'field' }, el('label', { for: id, textContent: label }), i, el('small', { textContent: hint }));
  };
  const save = quiet(async () => {
    if (draft.busy) return;
    const tag = { name: draft.name, terms: draft.terms.split(',') };
    draft.busy = true; renderTags();
    try {
      const count = await call('saveTag', tag);
      draft.name = draft.terms = '';
      plan = null; if (mode === 'ready') setMode('idle');
      toast(count ? `${n(count)} emails tagged ${tag.name.trim()}. They will not be cleaned.` : `Tag saved. No emails match yet, but new ones will be tagged.`);
    } finally { draft.busy = false; renderTags(); $('#tagname')?.focus(); }
  });
  const go = button('', save), exists = () => state.tags.some(t => t.name.toLowerCase() === draft.name.trim().toLowerCase());
  const label2 = () => { go.firstChild.textContent = draft.busy ? 'Tagging' : exists() ? 'Update tag' : 'Create tag'; };
  go.disabled = draft.busy; label2();
  root.replaceChildren(
    el('div', { className: 'head' }, el('h2', { textContent: 'Tags' }), el('p', { textContent: 'Label every email that contains a term, from your first email to the newest. Tagged emails are never cleaned, except when Gmail marks them as spam.' })),
    el('div', { className: 'form' }, field('tagname', 'Tag name', 'Appears as a label in Gmail', 'College'), field('tagterms', 'Terms', 'Separate with commas. Any one is enough', 'exam, marksheet, admit card'), go),
    el('div', { className: 'scroll pad' }, ...(state.tags.length ? state.tags.map(t => el('div', { className: 'row' },
      el('div', {}, el('strong', { textContent: t.name }), el('small', { textContent: t.terms.join(', ') })),
      el('b', { className: 'tally', textContent: `${n(t.count)} emails` }),
      el('button', { className: 'plain', textContent: 'Edit', ariaLabel: `Edit ${t.name}`, onclick: () => { draft.name = t.name; draft.terms = t.terms.join(', '); renderTags(); $('#tagterms').focus(); } }),
      el('button', { className: 'plain', textContent: 'Remove', ariaLabel: `Remove ${t.name}`, onclick: quiet(async () => { await call('removeTag', t.name); plan = null; if (mode === 'ready') setMode('idle'); toast(`${t.name} removed. Its emails keep the label in Gmail, but can be cleaned again.`); }) })))
      : [el('p', { textContent: 'No tags yet.' })])));
  if (had) $('#' + had)?.focus();
}

// ---------- rules ----------
const hour = h => new Date(2000, 0, 1, h).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
function renderRules() {
  const s = state.settings, root = $('#rules'), keep = root.querySelector('.scroll')?.scrollTop || 0;
  const sw = (checked, label, fn) => el('input', { type: 'checkbox', className: 'sw', checked, ariaLabel: label, onchange: quiet(e => fn(e.target.checked)) });
  const setRule = (k, v) => saveSettings({ rules: { ...s.rules, [k]: { ...s.rules[k], ...v } } });
  const row = (title, note, ...c) => el('div', { className: 'row' }, el('div', {}, el('strong', { textContent: title }), el('small', { textContent: note })), ...c);
  const add = el('input', { type: 'text', placeholder: 'name@example.com or example.com', ariaLabel: 'Sender to protect', spellcheck: false });
  const addSender = quiet(async () => { if (!add.value.trim()) return; const before = s.keepSenders.length; await saveSettings({ keepSenders: [...s.keepSenders, add.value] }); if (state.settings.keepSenders.length === before) toast('Enter a full address or a domain, such as example.com.'); });
  add.onkeydown = e => { if (e.key === 'Enter') addSender(); };
  root.replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: 'Rules' }), el('p', { textContent: 'How long each kind of mail stays. Zero days means it goes at the next cleanup.' })),
    el('div', { className: 'scroll pad' },
      ...BANDS.map(k => row(NAMES[k], NOTES[k],
        ...(k === 'spam' ? [] : [el('input', { type: 'number', min: k === 'old' ? 30 : 0, max: k === 'old' ? 3650 : 365, value: s.rules[k].days, disabled: !s.rules[k].on, ariaLabel: `${NAMES[k]}: days to keep`, onchange: quiet(e => setRule(k, { days: e.target.value })) }), el('span', { className: 'unit', textContent: 'days' })]),
        sw(s.rules[k].on, `Clean ${NAMES[k]}`, on => setRule(k, { on })))),
      el('h3', { textContent: 'Daily cleaning' }),
      row('Clean every day', state.reviewed ? phone ? 'Runs when you open Mailstorm after this time' : 'If the PC was off, it catches up when Mailstorm opens' : 'Available after your first cleanup', el('select', { ariaLabel: 'Time of day', onchange: quiet(e => saveSettings({ hour: +e.target.value })) }, ...Array.from({ length: 24 }, (_, h) => el('option', { value: h, textContent: hour(h), selected: h === s.hour }))), sw(s.auto, 'Clean every day', auto => saveSettings({ auto }))),
      phone ? null : row('Start with Windows', 'Opens quietly in the system tray', sw(s.startWithWindows, 'Start with Windows', v => saveSettings({ startWithWindows: v }))),
      row('Full effects', 'Turn off for less motion and no flashes', sw(!reduced, 'Full effects', on => { localStorage.setItem('effects', on ? 'full' : 'less'); location.reload(); })),
      el('h3', { textContent: 'Protected senders' }), el('p', { textContent: 'Mail from these addresses or domains is never cleaned, except when Gmail marks it as spam.' }),
      ...s.keepSenders.map(k => el('div', { className: 'row' }, el('strong', { textContent: k }), el('button', { className: 'plain', textContent: 'Remove', ariaLabel: `Remove ${k}`, onclick: quiet(() => saveSettings({ keepSenders: s.keepSenders.filter(x => x !== k) })) }))),
      el('div', { className: 'add' }, add, el('button', { textContent: 'Protect', onclick: addSender })),
      el('h3', { textContent: 'Accounts' }),
      ...(state.demo ? [row('Demo inboxes', 'Made-up mail', el('button', { className: 'plain', textContent: 'Leave demo', onclick: quiet(() => call('demo', false)) }))]
        : [...state.accounts.map(a => row(a, 'Signed in with Google', el('button', { className: 'plain', textContent: 'Disconnect', onclick: quiet(() => call('disconnect', a)) }))), button(state.accounts.length ? 'Connect another' : 'Connect Gmail', connect, 'plain')]),
      el('h3', { textContent: 'Credits' }), el('p', { textContent: 'Created by Keshav Rathi.' }), button('Privacy policy', quiet(() => call('privacy')), 'plain'),
      el('p', { className: 'version', textContent: `Mailstorm ${state.version}` })));
  root.querySelector('.scroll').scrollTop = keep;
}

// ---------- setup ----------
function renderSetup() {
  $('#setup').replaceChildren(el('div', { className: 'head' }, el('h2', { textContent: 'Connect your Gmail' }), el('p', { textContent: 'Google needs you to create a free key once. It takes about ten minutes, and your mail stays between this device and Google.' })),
    el('ol', { className: 'steps scroll' }, ...[
      'Open Google Cloud, sign in with your Gmail, create a project, and enable the Gmail API.',
      'Open "Google Auth Platform", press Get started, name the app Mailstorm, and choose External.',
      'Under Audience, add your own Gmail address as a test user. In testing mode, Google asks you to connect again every 7 days.',
      'Under Clients, create a client with the type Desktop app, and download its JSON file.',
      'Come back here and choose that file. Google will warn that the app is unverified, because it is your own. Choose Advanced, then continue, and tick the Gmail box.',
    ].map(t => el('li', { textContent: t }))),
    el('div', { className: 'foot' }, el('p'), button('Open Google Cloud', quiet(() => call('guide')), 'plain'), button('Choose key file', signIn)));
}

// ---------- live events ----------
api.on(e => {
  if (e.type === 'state') {
    const was = state; state = e.state; showWho();
    if (was.demo !== state.demo || was.active !== state.active || was.accounts.length !== state.accounts.length) { plan = null; const m = state.accounts.length ? 'idle' : 'welcome'; last = null; scannedOnce = false; view === 'storm' ? setMode(m) : go('storm').then(() => setMode(m)); }
    else if (view === 'rules') renderRules(); else if (view === 'tags') renderTags(); else if (view === 'history' && state.busy !== 'undo') renderHistory();
  } else if (e.type === 'scan' && mode === 'scanning') {
    if (e.counting) return void ($('#detail').textContent = `Counting your emails${e.of > 1 ? ` in ${e.account}` : ''}.`);
    const mins = Math.ceil(e.left / 60000), long = e.left > 45000;
    $('#detail').textContent = `Reading emails from the last ${state.settings.rules.old.days} days${e.of > 1 ? ` in ${e.account}, inbox ${e.inbox} of ${e.of}` : ''}.${long ? ` About ${mins} minute${mins > 1 ? 's' : ''} left, at the fastest speed Google allows. Progress is saved as it goes${phone ? ', so keep Mailstorm open' : ''}.` : ''}`;
    if (long && !$('#actions').children.length) $('#actions').append(button('Stop and use what is sorted', quiet(ev => { ev.currentTarget.disabled = true; return call('stopScan'); }), 'plain'));
    $('#progress .seen').textContent = `${n(e.done)} of ${n(e.total)} emails scanned`;
    progress(e.share); scene.tintTo(e.share);
  } else if (e.type === 'clean' && mode === 'cleaning') $('#detail').textContent = `${n(e.done)} of ${n(e.total)} moved to Trash.`;
  else if (e.type === 'auto' && e.total) { last = e; plan = null; if (view === 'storm') { scene.calm(.1); setMode('clean'); } }
});
const showWho = () => { $('#demo').hidden = !state.demo; $('#switch').hidden = !state.accounts.length; showRescan(); $('#who span').textContent = state.active || (state.accounts.length > 1 ? 'All inboxes' : state.accounts[0] || ''); };
document.querySelectorAll('#dock button').forEach(b => { b.onpointerdown = e => { if (e.button === 0) go(b.dataset.view); }; b.onclick = () => go(b.dataset.view); });
$('#rescan').onclick = scan;
// The phone's back button closes the inbox list, then returns to Storm, then leaves the app.
window.goBack = () => { if (!$('#inboxes').hidden) { closeInboxes(); return true; } if (view !== 'storm') { go('storm'); return true; } return false; };
addEventListener('resize', markNav);

state = await api.call('state');
showWho();
await document.fonts.ready;
markNav();
setMode(state.accounts.length ? 'idle' : 'welcome');
