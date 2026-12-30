import fs from 'node:fs';
import { blank } from './core.js';


/** One encrypted file (Windows DPAPI through Electron safeStorage). */
export class Store {
  constructor(file, crypt) {
    Object.assign(this, { file, crypt, data: blank() });
    if (!fs.existsSync(file)) return;
    try { this.data = { ...blank(), ...JSON.parse(crypt.decryptString(fs.readFileSync(file))) }; for (const a of this.data.accounts) { a.reviewed ??= this.data.reviewed; a.lastAuto ??= this.data.lastAuto; } }
    catch { fs.renameSync(file, `${file}.unreadable-${Date.now()}`); }
  }
  save = () => {
    fs.writeFileSync(this.file + '.tmp', this.crypt.encryptString(JSON.stringify(this.data)));
    fs.renameSync(this.file + '.tmp', this.file);
  };
}
