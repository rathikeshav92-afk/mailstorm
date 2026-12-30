// Screenshots every section and the frames of one transition. Run: npx electron scripts/sections.js <folder>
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

await shot('s-storm');
for (const n of names.slice(1)) { press(n); await wait(1500); await shot('s-' + n); }
const film = async (to, tag) => { const t = Date.now(), got = []; press(to); while (Date.now() - t < 600) { const at = Date.now() - t; got.push([at, await wc.capturePage()]); } got.forEach(([ms, i]) => fs.writeFileSync(path.join(out, `f-${tag}-${String(ms).padStart(4, '0')}.png`), i.resize({ width: 660 }).toPNG())); };
await film('tags', 'a'); await wait(900);
const fps = await js(`new Promise(ok=>{let n=0,last=performance.now(),worst=0,t0=last;document.querySelector('[data-view=history]').click();const f=x=>{worst=Math.max(worst,x-last);last=x;n++;x-t0<1100?requestAnimationFrame(f):ok(Math.round(n/1.1)+' fps, slowest frame '+Math.round(worst)+' ms')};requestAnimationFrame(f)})`);
console.log(fps); await wait(1500); press('storm'); await wait(1800); await click('Scan inbox'); await wait(6500); await shot('s-ready');
press('tags'); await wait(1500); await shot('s-tags-after');
app.exit();
}).catch(e => { console.log(e); app.exit(1); });
