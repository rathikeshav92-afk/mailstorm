// Presses the section bar with real mouse input, slowly and very fast. Run: npx electron scripts/clicks.js <folder>
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
const out = path.resolve(process.argv.at(-1));
fs.mkdirSync(out, { recursive: true });
process.env.MAILSTORM_DATA = path.join(out, 'data');
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('TIMEOUT'); app.exit(1); }, 75000);
await import('../main/index.js');
app.whenReady().then(async () => {
await wait(2500);
const w = BrowserWindow.getAllWindows()[0], wc = w.webContents;
wc.on('console-message', e => console.log('console:', e.message));
const js = c => wc.executeJavaScript(c, true);
const shot = async n => fs.writeFileSync(path.join(out, n + '.png'), (await wc.capturePage()).toPNG());
const click = t => js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim().startsWith(${JSON.stringify(t)})); if(!b) return 'MISSING ${t}'; b.click(); return 'ok'})()`).then(r => console.log(t, r));
wc.reload(); await wait(3500);
await shot('1-welcome');
await click('Try the demo'); await wait(2500);

const names = ['storm', 'review', 'tags', 'history', 'rules'];
const at = await js(`Object.fromEntries([...document.querySelectorAll('#dock button')].map(b=>{const r=b.getBoundingClientRect();return [b.dataset.view,[Math.round(r.x+r.width/2),Math.round(r.y+r.height/2)]]}))`);
const press = n => { const [x, y] = at[n]; for (const type of ['mouseDown', 'mouseUp']) wc.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 }); };
const shown = () => js(`[...document.querySelectorAll('main > .view')].filter(v=>!v.hidden).map(v=>v.id)+'|'+document.querySelector('#dock [aria-current]').dataset.view`);
let bad = 0, slowest = 0;
for (const n of ['review', 'tags', 'history', 'rules', 'storm', 'rules', 'review']) {
  const t = Date.now(); press(n);
  while (!(await shown()).split('|')[0].split(',').includes(n) && Date.now() - t < 2000) await wait(5);
  const ms = Date.now() - t; slowest = Math.max(slowest, ms); if (ms >= 2000) bad++;
  await wait(900);
}
console.log('single presses missed:', bad, ' slowest to show section:', slowest, 'ms');
let wrong = 0;
for (const gap of [20, 60, 120, 200, 300, 400, 550]) for (let k = 0; k < 4; k++) {
  let n; for (let i = 0; i < 5; i++) { do n = names[Math.floor(Math.random() * 5)]; while (0); press(n); await wait(gap); }
  let got; for (let i = 0; i < 80 && (got = await shown()) !== n + '|' + n; i++) await wait(10); if (got !== n + '|' + n) { wrong++; console.log('gap', gap, 'wanted', n, 'got', got); }
}
console.log('rapid runs ending on the wrong section:', wrong, 'of 28');
press('tags'); await wait(1300); await shot('c-tags'); console.log('version', await js(`window.mailstorm.call('state').then(s=>s.version)`));
app.exit();
}).catch(e => { console.log(e); app.exit(1); });
