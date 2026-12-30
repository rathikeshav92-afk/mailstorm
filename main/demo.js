import { DAY } from './rules.js';

/** In-memory mailbox with the same methods as Gmail. Used by demo mode and the tests. */
export class FakeMail {
  constructor(messages, delay = 0) { this.box = new Map(messages.map(m => [m.id, { labels: [], threadId: m.id, snippet: '', ...m }])); this.delay = delay; this.labels = {}; }
  wait() { return this.delay ? new Promise(r => setTimeout(r, this.delay)) : null; }
  pick(f) { return [...this.box.values()].filter(f).map(({ id, threadId }) => ({ id, threadId })); }
  has(m, ...l) { return l.some(x => m.labels.includes(x)); }
  async starredThreads() { return new Set(this.pick(m => this.has(m, 'STARRED')).map(m => m.threadId)); }
  async search(terms) { return this.pick(m => !this.has(m, 'SPAM', 'TRASH', 'SENT') && terms.some(t => `${m.from} ${m.subject} ${m.snippet}`.toLowerCase().includes(t))); }
  async listLabel(id) { return this.pick(m => this.has(m, id) && !this.has(m, 'TRASH')); }
  async listSpam() { return this.pick(m => this.has(m, 'SPAM') && !this.has(m, 'TRASH')); }
  async listSince(ts) { return this.pick(m => m.date >= ts && !this.has(m, 'SPAM', 'TRASH', 'SENT')); }
  async listOlderThan(ts, inbox, keep = []) { return this.pick(m => m.date < ts && !this.has(m, 'SPAM', 'TRASH', 'SENT', 'STARRED') && this.has(m, 'INBOX') === inbox && !keep.some(k => m.from.includes(k))); }
  async getMeta(id) { await this.wait(); const m = this.box.get(id); return m ? { ...m, labels: [...m.labels] } : null; }
  async ensureLabels(names) { return Object.fromEntries(names.map(n => [n, n])); }
  async modify(ids, add, remove) {
    if (this.delay) await new Promise(r => setTimeout(r, 180));
    for (const id of ids) { const m = this.box.get(id); m.labels = [...new Set([...m.labels.filter(l => !remove.includes(l)), ...add])]; }
  }
}

const P = 'CATEGORY_PROMOTIONS', U = 'CATEGORY_UPDATES';
const SEEDS = [
  [46, 85, [P], [['Myntra <offers@example-myntra.com>', 'End of season sale: flat 60% off'], ['Nykaa <news@example-nykaa.com>', 'Your weekend beauty picks'], ['MakeMyTrip <deals@example-mmt.com>', 'Goa from ₹2,999, limited time'], ['Udemy <no-reply@example-udemy.com>', 'Courses from ₹449, last chance'], ['Croma <promo@example-croma.com>', 'Up to 40% off on headphones']]],
  [16, 60, [U], [['Zomato <noreply@zomato.example>', 'Your Zomato order from Biryani Blues'], ['Swiggy <noreply@swiggy.example>', 'Your Swiggy order was delivered'], ['Blinkit <noreply@blinkit.example>', 'Order confirmed: 8 items']]],
  [14, 85, [U], [['Amazon <auto-confirm@amazon.example>', 'Shipped: USB-C cable, 2 metres'], ['Flipkart <noreply@flipkart.example>', 'Your order has been placed'], ['Decathlon <orders@decathlon.example>', 'Order delivered: running shoes']]],
  [14, 30, [U], [['HDFC Bank <alerts@hdfc.example>', 'OTP for your transaction'], ['GitHub <noreply@github.example>', 'Your verification code'], ['IRCTC <otp@irctc.example>', 'One time password for login']]],
  [12, 25, [U], [['Airtel <billing@airtel.example>', 'Reminder: your bill is due on Friday'], ['Google Calendar <calendar-notification@google.example>', 'Reminder: dentist at 5 pm'], ['Netflix <info@netflix.example>', 'Your plan renews in 3 days']]],
  [12, 60, ['CATEGORY_PERSONAL'], [['Aarav Mehta <aarav@example.com>', 'Photos from Sunday'], ['Neha Kapoor <neha@example.com>', 'Lunch this week?'], ['Dad <dad@example.com>', 'Train timings']]],
  [10, 80, [U], [['HDFC Bank <statements@hdfc.example>', 'Your account statement is ready'], ['LinkedIn <notifications@linkedin.example>', 'You appeared in 4 searches']]],
];

export function demoMessages(now = Date.now(), seed = 7, size = 3) {
  const out = [];
  let n = 0, r = seed;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const add = (from, subject, date, labels, extra) => out.push({ id: `demo${seed}-${n++}`, from, subject, date, labels, bulk: !labels.includes('CATEGORY_PERSONAL'), ...extra });
  for (const [count, span, labels, kinds] of SEEDS) for (let i = 0; i < count * size; i++) {
    const [from, subject] = kinds[i % kinds.length];
    add(from, subject, now - rnd() * span * DAY, ['INBOX', ...labels, ...(labels[0] === 'CATEGORY_PERSONAL' && i % 7 === 0 ? ['STARRED'] : [])]);
  }
  for (let i = 0; i < 40; i++) add(['Lucky Winner <claim@prize.example>', 'Crypto Desk <vip@coins.example>'][i % 2], ['You have won an iPhone', 'Double your money in 24 hours'][i % 2], now - rnd() * 25 * DAY, ['SPAM']);
  for (let i = 0; i < 150; i++) { const [, , l, k] = SEEDS[i % SEEDS.length], [f, s] = k[i % k.length]; add(f, s, now - (92 + rnd() * 700) * DAY, ['INBOX', ...l]); }
  return out;
}
