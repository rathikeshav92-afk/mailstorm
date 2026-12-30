// A slow scan of the demo inbox: time left, stopping early and carrying on. Run: npx electron scripts/long.js <folder>
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { FakeMail } from '../main/demo.js';
const out = path.resolve(process.argv.at(-1)); fs.mkdirSync(out, { recursive: true });
process.env.MAILSTORM_DATA = path.join(out, 'data');
FakeMail.prototype.timeFor = c => c * 1500; FakeMail.prototype.wait = () => new Promise(r => setTimeout(r, 200));
const wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('TIMEOUT'); app.exit(1); }, 60000);
await import('../main/index.js');
app.whenReady().then(async () => {
  await wait(2500);
  const w = BrowserWindow.getAllWindows()[0], wc = w.webContents, js = c => wc.executeJavaScript(c, true);
  wc.on('console-message', e => console.log('console:', e.message));
  const shot = async n => fs.writeFileSync(path.join(out, n + '.png'), (await wc.capturePage()).toPNG());
  const click = t => js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.trim().startsWith(${JSON.stringify(t)})); if(!b) return 'MISSING ${t}'; b.click(); return 'ok'})()`).then(r => console.log(t, r));
  const text = () => js(`[document.querySelector('#headline').ariaLabel, document.querySelector('#detail').textContent, document.querySelector('.seen').textContent, document.querySelector('.pct').textContent, document.querySelector('#actions').textContent].join(' | ')`).then(console.log);
  wc.reload(); await wait(3000);
  await click('Try the demo'); await wait(2000); await click('Scan'); await wait(4500); await text(); await shot('1-long');
  await click('Stop'); await wait(3500); await text(); await shot('2-stopped');
  await click('Carry on'); await wait(1200); await text(); await wait(12000); await text(); await shot('3-done');
  app.exit();
}).catch(e => { console.log(e); app.exit(1); });
