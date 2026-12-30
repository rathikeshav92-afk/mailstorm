// Renders assets/icon.svg to assets/icon.png. Run with: npx electron scripts/icon.js
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
const w = new BrowserWindow({ width: 512, height: 512, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
const svg = fs.readFileSync('assets/icon.svg', 'utf8');
await w.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;overflow:hidden">${svg}`));
await new Promise(r => setTimeout(r, 500));
fs.writeFileSync('assets/icon.png', (await w.webContents.capturePage()).toPNG());
app.exit();
});
setTimeout(() => app.exit(1), 20000);
