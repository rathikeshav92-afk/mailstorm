// Trains main/model.json.
//   node training/train.js --test   learn from the train split only, then score unseen wording
//   node training/train.js --final  learn from every split. This is the model the app ships.
import fs from 'node:fs';
import { CLASSES, emails } from './data.js';
import { features, predict } from '../main/model.js';
import { classify, classifyByRules } from '../main/rules.js';

const final = process.argv.includes('--final');
const train = (final ? ['train', 'dev', 'test'] : ['train']).flatMap(s => emails(s, 40)).map(m => ({ y: CLASSES.indexOf(m.category), f: features(m) }));
const count = new Map();
for (const { f } of train) for (const x of f) count.set(x, (count.get(x) || 0) + 1);
const W = new Map([...count].filter(([, n]) => n >= 5).map(([x]) => [x, { w: new Float64Array(CLASSES.length), g: new Float64Array(CLASSES.length).fill(1e-6) }]));
const size = CLASSES.map((_, c) => train.filter(t => t.y === c).length), avg = train.length / CLASSES.length;
let seed = 11; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;

for (let epoch = 1; epoch <= 12; epoch++) {
  let loss = 0;
  for (let i = train.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [train[i], train[j]] = [train[j], train[i]]; }
  for (const { y, f } of train) {
    const act = f.filter(x => rnd() > .35).map(x => W.get(x)).filter(Boolean); // feature dropout: do not lean on one phrase
    const z = CLASSES.map((_, c) => act.reduce((s, a) => s + a.w[c], 0)), top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b);
    loss -= Math.log(e[y] / sum);
    for (let c = 0; c < CLASSES.length; c++) {
      const d = (e[c] / sum - (c === y ? 1 : 0)) * avg / size[y];
      for (const a of act) { const g = d + 2e-4 * a.w[c]; a.g[c] += g * g; a.w[c] -= .15 * g / Math.sqrt(a.g[c]); }
    }
  }
  if (epoch % 4 === 0) console.log(`epoch ${epoch}  loss ${(loss / train.length).toFixed(4)}`);
}
const model = { classes: CLASSES, weights: Object.fromEntries([...W].map(([x, a]) => [x, [...a.w].map(v => +v.toFixed(2))])) };
fs.writeFileSync(new URL('../main/model.json', import.meta.url), JSON.stringify(model));
console.log(`${train.length} training emails, ${W.size} features`);

function report(name, set, fn) {
  let ok = 0, lost = 0; const bad = new Map();
  for (const m of set) {
    const got = fn(m);
    if (got === m.category) ok++; else {
      if (m.category === 'keep') lost++;
      const k = `${m.template} -> ${got}`; if (!bad.has(k)) bad.set(k, [0, m.subject + ' | ' + m.snippet]); bad.get(k)[0]++;
    }
  }
  console.log(`${name}: ${(100 * ok / set.length).toFixed(2)}%  (${ok}/${set.length}), important mail wrongly sorted: ${lost}`);
  return bad;
}
const splits = final || process.argv.includes('--test') ? ['train', 'dev', 'test'] : ['train', 'dev'];
for (const s of splits) {
  const set = emails(s, 25, 77);
  report(`${s} rules only`, set, classifyByRules);
  report(`${s} model only`, set, m => predict(model, m).category);
  const bad = report(`${s} combined  `, set, classify);
  for (const [k, [n, eg]] of bad) console.log(`   ${n}x ${k}: ${eg}`);
}
