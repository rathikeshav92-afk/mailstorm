import { build } from 'esbuild';
import { cp, readFile, writeFile } from 'node:fs/promises';
await build({ entryPoints: ['renderer/app.js', 'renderer/style.css'], bundle: true, minify: true, outdir: 'dist-ui', format: 'esm', target: 'chrome140', loader: { '.woff2': 'file' }, logLevel: 'warning' });
// The phone app: the same screens, with the core running inside the page.
const www = 'mobile/android/assets';
await build({ entryPoints: { app: 'mobile/entry.js', style: 'renderer/style.css' }, bundle: true, minify: true, outdir: www, format: 'esm', target: 'chrome105', supported: { 'top-level-await': true }, loader: { '.woff2': 'file' }, logLevel: 'warning' });
const page = (await readFile('renderer/index.html', 'utf8')).replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">');
await writeFile(`${www}/index.html`, page);
await cp('renderer/index.html', 'dist-ui/index.html');
