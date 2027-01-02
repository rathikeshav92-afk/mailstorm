import { app, BrowserWindow, Tray, Menu, Notification, dialog, ipcMain, nativeImage, powerMonitor, powerSaveBlocker, safeStorage, session, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Store } from './store.js';
import { createCore } from './core.js';
import { signIn } from './auth.js';

const root = path.join(import.meta.dirname, '..');
const icon = nativeImage.createFromPath(path.join(root, 'assets/icon.png'));
let win, tray, store, core, signin = null, awake = null, quitting = false;

if (process.env.MAILSTORM_DATA) app.setPath('userData', process.env.MAILSTORM_DATA);
// The installed app must not open a debugging door through which another program could read mail or sign-ins.
if (app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe'].some(s => app.commandLine.hasSwitch(s))) app.exit(1);
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', show);
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => {});
  app.whenReady().then(start);
}

const host = {
  version: app.getVersion(),
  send: (type, data) => win && !win.isDestroyed() && win.webContents.send('event', { type, ...data }),
  notify, show,
  open: url => shell.openExternal(url),
  signIn(client) { signin = signIn(client, u => shell.openExternal(u)); return signin.result.finally(() => { signin = null; }); },
  cancelSignIn: () => signin?.cancel(),
  // A long scan must not be cut off by the PC going to sleep.
  awake(on) { if (awake !== null) powerSaveBlocker.stop(awake); awake = on ? powerSaveBlocker.start('prevent-app-suspension') : null; },
  async pickKey() {
    const r = await dialog.showOpenDialog(win, { title: 'Choose your Google key file', filters: [{ name: 'Google key', extensions: ['json'] }], properties: ['openFile'] });
    return r.canceled ? null : fs.readFileSync(r.filePaths[0], 'utf8');
  },
  startAtLogin(on, was) { if (on !== was) app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: app.isPackaged ? ['--hidden'] : [root, '--hidden'] }); },
};

function notify(body) {
  const n = new Notification({ title: 'Mailstorm', body, icon });
  n.on('click', show);
  n.show();
}

function show() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
}

function createWindow(hidden = false) {
  win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 1040, minHeight: 680, show: false, icon, backgroundColor: '#16296f', title: 'Mailstorm',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 44 },
    webPreferences: { preload: path.join(import.meta.dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.loadFile(path.join(root, 'dist-ui/index.html'));
  if (!hidden) win.once('ready-to-show', () => win.show());
  win.on('close', e => {
    if (quitting) return;
    // Stay in the tray only when there is a daily job to do.
    if (store.data.settings.auto) { e.preventDefault(); win.hide(); } else { quitting = true; app.quit(); }
  });
}

function start() {
  app.setAppUserModelId('local.mailstorm.app');
  if (!safeStorage.isEncryptionAvailable()) { dialog.showErrorBox('Mailstorm', 'Windows encryption is unavailable, so your Google sign-in cannot be stored safely.'); return app.exit(1); }
  store = new Store(path.join(app.getPath('userData'), 'mailstorm.dat'), safeStorage);
  // Installers ship with Mailstorm's Google key, so people only press Allow. A source build asks for a key file.
  if (!store.data.client) try { store.data.client = JSON.parse(fs.readFileSync(path.join(root, 'key.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  core = createCore(store, host);
  session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
  ipcMain.handle('call', async (e, name, arg) => {
    if (e.sender !== win?.webContents) return { error: 'Not allowed.' };
    return core.call(name, arg);
  });
  Menu.setApplicationMenu(null);
  if (process.argv.includes('--demo')) core.call('demo', true);
  createWindow(process.argv.includes('--hidden'));
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('Mailstorm');
  tray.on('click', show);
  tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open Mailstorm', click: show }, { type: 'separator' }, { label: 'Quit', click: () => app.quit() }]));
  setInterval(core.tick, 10 * 60000);
  setTimeout(core.tick, 15000);
  powerMonitor.on('resume', () => setTimeout(core.tick, 20000));
}
