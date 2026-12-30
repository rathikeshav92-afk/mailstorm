// A small softmax classifier that runs on the device itself. Trained by training/train.js.
import weights from './model.json' with { type: 'json' };

const FOOD = /(^|\W)(zomato|swiggy|eatsure|faasos|dominos|domino's|pizzahut|kfc|mcdonalds|mcdelivery|burgerking|ubereats|doordash|grubhub|deliveroo|foodpanda|blinkit|grofers|zepto|zeptonow|bigbasket)(\W|$)/i;
const STOP = new Set('the a an to of for in on is are and with at by it this that be we us our from has have been was will'.split(' '));

const words = s => (s.toLowerCase().normalize('NFKC')
  .replace(/https?:\S+/g, ' ')
  .replace(/(₹|\brs\.?|\binr|\$|€|£)\s?[\d,.]+/g, ' xmoney ')
  .replace(/\b\d{1,3}\s?%/g, ' xpercent ')
  .replace(/\b\d{9,}\b/g, ' xlong ').replace(/\b\d{4,8}\b/g, ' xcode ').replace(/\b\d+\b/g, ' xnum ')
  .match(/[\p{L}\p{M}]+/gu) || []).map(w => w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);

export function features(m) {
  const f = new Set(), subject = words(m.subject || ''), body = words(m.snippet || '');
  for (const [p, ws] of [['s', subject], ['b', body]]) {
    ws.forEach((w, i) => {
      if (!STOP.has(w)) { f.add(`${p}:${w}`); f.add(`w:${w}`); }
      if (i) { f.add(`${p}:${ws[i - 1]} ${w}`); f.add(`w:${ws[i - 1]} ${w}`); }
    });
  }
  if (FOOD.test(`${m.from} ${m.subject}`)) f.add('foodbrand');
  if ((m.labels || []).includes('CATEGORY_PROMOTIONS')) f.add('promotab');
  if (m.bulk) f.add('bulk');
  f.add('bias');
  return [...f];
}

export function predict(model, m) {
  const k = model.classes.length, z = new Array(k).fill(0);
  for (const f of features(m)) { const w = model.weights[f]; if (w) for (let c = 0; c < k; c++) z[c] += w[c]; }
  const top = Math.max(...z), e = z.map(v => Math.exp(v - top)), sum = e.reduce((a, b) => a + b);
  const best = z.indexOf(top);
  return { category: model.classes[best], p: 1 / sum, probs: Object.fromEntries(model.classes.map((c, i) => [c, e[i] / sum])) };
}

export const model = () => weights;
