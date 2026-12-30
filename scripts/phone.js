// Runs the real phone bundle at phone size, with a stand-in for the Java side. Run: npx electron scripts/phone.js <folder>
import { app, BrowserWindow, protocol, net } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = path.resolve(process.argv.at(-1)); fs.mkdirSync(out, { recursive: true });
app.setPath('userData', path.join(out, 'data'));
const wait = ms => new Promise(r => setTimeout(r, ms)), www = path.resolve('mobile/android/assets');
setTimeout(() => { console.log('TIMEOUT'); app.exit(1); }, 58000);
protocol.registerSchemesAsPrivileged([{ scheme: 'phone', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.whenReady().then(async () => {
  protocol.handle('phone', r => net.fetch(pathToFileURL(path.join(www, new URL(r.url).pathname)).href));
  fs.writeFileSync(path.join(out, 'native.cjs'), `
    window.__saved = ''; window.__log = [];
    const mail = Array.from({ length: 300 }, (_, i) => ({ id: 'm' + i }));
    const answer = (url, body) => url.includes('/token') ? { access_token: 'a', refresh_token: 'r', expires_in: 3600, scope: 'https://www.googleapis.com/auth/gmail.modify' }
      : url.endsWith('/profile') ? { emailAddress: 'person@test.example' } : url.endsWith('/labels') ? { labels: [], id: 'L1' }
      : /messages\\/m/.test(url) ? { threadId: 't', labelIds: ['INBOX','CATEGORY_PROMOTIONS'], internalDate: String(Date.now() - 864e5), snippet: '', payload: { headers: [{ name: 'From', value: 'Shop <a@shop.example>' }, { name: 'Subject', value: 'Sale: 50% off, last chance' }, { name: 'List-Unsubscribe', value: 'x' }] } }
      : /messages\\?/.test(url) ? { messages: decodeURIComponent(url).includes('after:') ? mail.map(m => ({ ...m, threadId: m.id })) : [] } : {};
    window.Native = { version: () => 'test', load: () => '', save: t => { window.__saved = t; return true; }, key: () => '{"id":"cid","secret":"s"}', awake() {}, 
      open: u => { window.__opened = u; }, listen: (id, st) => { window.__state = st; setTimeout(() => nativeReply(id, true, '5123'), 20); }, awaitSignIn: id => { window.__await = id; }, cancelSignIn: () => nativeReply(window.__await, false, 'cancelled'),
      http: (id, method, url, headers, body) => { window.__log.push([method, url, headers, body]); setTimeout(() => nativeReply(id, true, JSON.stringify({ status: url.includes('batchModify') ? 204 : 200, body: url.includes('batchModify') ? '' : JSON.stringify(answer(url, body)) })), 15); } };`);
  const w = new BrowserWindow({ width: 412, height: 892, useContentSize: true, frame: false, webPreferences: { preload: path.join(out, 'native.cjs'), contextIsolation: false, sandbox: false } });
  const wc = w.webContents; wc.on('console-message', e => console.log('console:', e.message));
  const js = c => wc.executeJavaScript(c, true);
  const shot = async n => fs.writeFileSync(path.join(out, n + '.png'), (await wc.capturePage()).toPNG());
  const click = t => js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim().startsWith(${JSON.stringify(t)})); if(!b) return 'MISSING ${t}'; b.click(); return 'ok'})()`).then(r => r === 'ok' || console.log(r));
  const nav = async v => { await js(`document.querySelector('[data-view=${v}]').click()`); await wait(900); };
  const fits = async n => { const r = await js(`(()=>{const W=innerWidth,bad=[...document.querySelectorAll('main *, header *, nav *')].filter(e=>e.offsetParent&&!e.closest('.rail')&&!e.matches('.c,.w')).filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>W+1||r.left<-1)}).map(e=>e.tagName+'.'+e.className);const h=[...document.querySelectorAll('button,select')].filter(e=>e.offsetParent).filter(e=>e.getBoundingClientRect().height<36).map(e=>e.textContent.slice(0,14));return JSON.stringify({bad:bad.slice(0,6),small:h.slice(0,8)})})()`); if (r !== '{"bad":[],"small":[]}') console.log(n, r); };
  await w.loadURL('phone://app/index.html'); await wait(1500); await js('nativeInsets(30, 20)'); await wait(1200);
  await shot('1-welcome'); await fits('welcome');
  await click('Try the demo'); await wait(2200); await shot('2-idle'); await fits('idle');
  await js(`document.querySelector('#rescan').click()`); await wait(1700); await shot('3-scan'); await fits('scan'); await wait(4800); await shot('4-ready'); await fits('ready');
  await nav('review'); await shot('5-review'); await fits('review');
  await nav('tags'); await js(`(()=>{for(const [i,v] of [['tagname','Bank'],['tagterms','hdfc, statement']]){const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('input'))}})()`); await click('Create tag'); await wait(900); await shot('6-tags'); await fits('tags');
  await nav('rules'); await shot('7-rules'); await fits('rules');
  await nav('storm'); await js(`document.querySelector('#rescan').click()`); await wait(3500); await click('Move'); await wait(5500); await nav('history'); await shot('8-history'); await fits('history');
  console.log('back button:', await js(`[goBack(), document.querySelector('#dock [aria-current]').dataset.view, goBack()].join()`)); await wait(700);
  await js(`document.querySelector('#who').click()`); await wait(700); await shot('9-inboxes'); await fits('inboxes'); await click('Leave demo'); await wait(800);
  // Sign in: abandon once, try again, then finish, scan and clean, all against stand-in Google replies.
  await click('Connect Gmail'); await wait(200); const first = await js('__state'); await click('Connect Gmail'); await wait(300);
  const url = new URL(await js('__opened')); const second = await js('__state');
  console.log('sign-in page:', url.host, url.searchParams.get('redirect_uri'), url.searchParams.get('code_challenge_method'), 'fresh state:', first !== second, 'state matches:', url.searchParams.get('state') === second);
  await js(`nativeReply(__await, true, 'code=abc&state='+__state)`); await wait(1200);
  console.log('connected:', await js(`document.querySelector('#who').textContent.trim()`), '| encrypted store called with account:', await js(`__saved.includes('person@test.example')`));
  await js(`document.querySelector('#rescan').click()`); await wait(3400); await shot('10-long'); await fits('long'); console.log(await js(`document.querySelector('#detail').textContent+' | '+document.querySelector('.seen').textContent`));
  await click('Stop'); await wait(1500); await shot('11-stopped'); await fits('stopped'); console.log(await js(`document.querySelector('#detail').textContent`)); console.log(await js(`document.querySelector('#headline').ariaLabel`));
  await click('Move'); await wait(3500); console.log(await js(`document.querySelector('#headline').ariaLabel`), await js(`JSON.stringify(__log.filter(l=>l[0]==='POST'&&l[1].includes('batchModify')).map(l=>l[3]))`));
  console.log('hosts used:', await js(`[...new Set(__log.map(l=>new URL(l[1]).host))].join()`));
  app.exit();
}).catch(e => { console.log(e); app.exit(1); });
