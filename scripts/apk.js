// Builds release/Mailstorm.apk with the plain Android tools. Run: npm run phone -- <Google key file>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseClientFile } from '../main/oauth.js';
const A = 'mobile/android', out = `${A}/out`, key = `${A}/assets/key.json`, home = process.env.USERPROFILE;
if (process.argv[2]) fs.writeFileSync(key, JSON.stringify(parseClientFile(fs.readFileSync(process.argv[2], 'utf8'))));
if (!fs.existsSync(key)) throw new Error('Give the Google key file once: npm run phone -- <file>');
const sdk = process.env.ANDROID_HOME, tools = path.join(sdk, 'build-tools/35.0.0'), jar = path.join(sdk, 'platforms/android-35/android.jar'), java = path.join(process.env.JAVA_HOME, 'bin');
const run = (exe, ...args) => execFileSync(exe, args, { stdio: ['ignore', 'inherit', 'inherit'] });
const files = (dir, end) => fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith(end)).map(f => path.join(dir, f));
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')), [a, b, c] = version.split('.').map(Number);
fs.rmSync(out, { recursive: true, force: true }); for (const d of ['gen', 'classes', 'dex']) fs.mkdirSync(`${out}/${d}`, { recursive: true });
run(path.join(tools, 'aapt2.exe'), 'compile', '--dir', `${A}/res`, '-o', `${out}/res.zip`);
run(path.join(tools, 'aapt2.exe'), 'link', '-o', `${out}/base.apk`, '-I', jar, '--manifest', `${A}/AndroidManifest.xml`, '-A', `${A}/assets`, '--java', `${out}/gen`, '--min-sdk-version', '26', '--target-sdk-version', '35', '--version-code', String(a * 10000 + b * 100 + c), '--version-name', version, `${out}/res.zip`);
run(path.join(java, 'javac.exe'), '--release', '11', '-encoding', 'UTF-8', '-Xlint:-options', '-classpath', jar, '-d', `${out}/classes`, ...files(`${A}/java`, '.java'), ...files(`${out}/gen`, '.java'));
run(path.join(java, 'java.exe'), '-cp', path.join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', `${out}/dex`, ...files(`${out}/classes`, '.class'));
run(path.join(java, 'jar.exe'), 'uf', `${out}/base.apk`, '-C', `${out}/dex`, 'classes.dex');
run(path.join(tools, 'zipalign.exe'), '-f', '-p', '4', `${out}/base.apk`, `${out}/aligned.apk`);
// Signed with this PC's own Android key. Updates must be signed with the same one.
run(path.join(java, 'java.exe'), '-jar', path.join(tools, 'lib/apksigner.jar'), 'sign', '--ks', path.join(home, '.android/debug.keystore'), '--ks-pass', 'pass:android', '--out', 'release/Mailstorm.apk', `${out}/aligned.apk`);
fs.rmSync('release/Mailstorm.apk.idsig', { force: true });
console.log('release/Mailstorm.apk', version);
