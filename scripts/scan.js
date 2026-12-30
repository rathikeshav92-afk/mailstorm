// Watches the progress bar through a scan, a rescan and an all-inboxes scan. Run: npx electron scripts/scan.js <folder>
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


const read = () => js(`({head:document.querySelector('#headline').ariaLabel,hidden:document.querySelector('#progress').hidden,now:document.querySelector('#progress .track').getAttribute('aria-valuenow'),text:document.querySelector('#progress .pct').textContent,btn:document.querySelector('#rescan').textContent.trim(),detail:document.querySelector('#detail').textContent})`);
const watch = async (tag, shotAt) => {
  const seen = []; let took = false; const t = Date.now();
  for (;;) { const s = await read(); if (s.hidden && seen.length) break; if (!s.hidden) { seen.push(s.now === null ? -1 : Number(s.now)); if (!took && s.now >= shotAt) { took = true; await shot(tag); console.log(tag, JSON.stringify(s)); } } if (Date.now() - t > 20000) break; await wait(15); }
  const back = seen.some((v, i) => i && v < seen[i - 1]);
  console.log(tag, 'values', [...new Set(seen)].length, 'max', Math.max(...seen), 'went backwards', back, 'ms', Date.now() - t, '|', (await read()).head, '|', (await read()).btn);
};
await shot('p-idle'); console.log((await read()).btn);
await click('Scan'); await watch('p-scan', 40); await wait(3200); await shot('p-ready');
await js(`document.querySelector('[data-view=review]').click()`); await wait(700);
await js(`document.querySelector('.mail button').click()`); await wait(100); const kept = await js(`document.querySelector('.foot .go').textContent`); await shot('p-review');
await js(`document.querySelector('#rescan').click()`); await watch('p-rescan', 90); console.log('kept choice before:', kept, 'after:', await read().then(s => s.head), await js(`document.querySelector('#actions .go').textContent`));
await js(`document.querySelector('#who').click()`); await wait(200); await click('All inboxes'); await wait(900); console.log('after switching:', (await read()).btn);
await js(`document.querySelector('#rescan').click()`); await watch('p-all', 55); await wait(300); w.setSize(1040, 680); await wait(2500); await shot('p-small');
app.exit();
}).catch(e => { console.log(e); app.exit(1); });
