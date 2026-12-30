// Sorting. Nothing here touches the network.
import { model, predict } from './model.js';

export const RULES_VERSION = 2;
export const DAY = 86400000;

export const CATEGORIES = {
  promo:    { label: 'Mailstorm/Promotions', days: 0 },
  spam:     { label: 'Mailstorm/Spam', days: 0 },
  food:     { label: 'Mailstorm/Food orders', days: 0 },
  shopping: { label: 'Mailstorm/Shopping orders', days: 30 },
  otp:      { label: 'Mailstorm/OTP', days: 7 },
  reminder: { label: 'Mailstorm/Reminders', days: 7 },
  old:      { label: 'Mailstorm/Older mail', days: 90 },
};

export const defaultSettings = () => ({
  rules: Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, { on: true, days: v.days }])),
  auto: false,
  hour: 9,
  startWithWindows: false,
  keepSenders: [],
});

const OTP_SUBJECT = /\b(otp|one[- ]?time (password|passcode|pin|code)|(verification|security|log[- ]?in|sign[- ]?in|access|authentication|confirmation) code|passcode|verify your (e-?mail|account|identity))\b/i;
const OTP_BODY = /\b(otp|code|passcode|password)\b[^.\n]{0,60}(\bis|:)\s*[A-Z]{0,2}-?\d{4,8}\b|\b\d{4,8} is your\b/i;

const FOOD = /(^|\.)(zomato|swiggy|eatsure|faasos|dominos|pizzahut|kfc|mcdonalds|mcdelivery|burgerking|ubereats|doordash|grubhub|deliveroo|foodpanda|blinkit|grofers|zepto|zeptonow|bigbasket)\./i;
const ORDER = /\b(your .{0,40}\border\b|order (is |has been |was )?(confirm\w*|placed|received|successful\w*|shipped|dispatched|delivered|cancell?ed|details|summary|update)|order\s*(#|no\.?|number|id)|thank(s| you) for (your )?(order\w*|purchase|shopping)|out for delivery|(package|parcel|shipment|item)s? (is |has |have |was )?(been )?(shipped|dispatched|delivered|on (its|the) way|arriv\w+)|(shipped|dispatched|delivered|ordered):)/i;
const NOT_ORDER = /\b(purchase order|work order|court|money order|standing order|stock|shares?|trade|trading|contract note|mutual fund|limit order|(buy|sell) order|order executed)\b/i;

const DEAL = /(\b\d{1,3}\s?% ?(off|cashback|discount)|\bflat (rs\.?|₹|\$)?\s?\d+|\b(sale|coupon|promo code|voucher|discount|cashback|clearance|limited[- ]time|exclusive offer|special offer|best deals?|deals? (of|for|on)|offers? (inside|for you|ends?)|buy (1|one) get|bogo|free shipping|shop now|last chance|unlock \d+)\b)/i;
const REMINDER = /(\breminder\b|\bdon.?t forget\b|\b(is |payment |bill )due\b|\bdue (today|tomorrow|soon|on|in \d+)\b|\bstart(s|ing) (soon|in \d+|tomorrow)\b|\b(expires?|expiring|renews?) (soon|today|tomorrow|in \d+)\b|\bupcoming (event|appointment|payment|meeting|bill|renewal)\b)/i;
const ROBOT = /(^|[._+-])(no[._-]?reply|do[._-]?not[._-]?reply|notifications?|notify|alerts?|mailer|newsletter|news|offers?|promo(tions?)?|marketing|orders?|billing|updates?|reminders?|auto[._-]?confirm|shipment|tracking|account|security|verify|otp|hello|info|support|service|care|team|calendar-notification)([._+-]|\d|$)/i;
const AUTO_LABELS = ['CATEGORY_PROMOTIONS', 'CATEGORY_UPDATES', 'CATEGORY_SOCIAL', 'CATEGORY_FORUMS'];

export function address(from = '') {
  const m = from.match(/<([^<>]+)>\s*$/);
  return (m ? m[1] : from).trim().toLowerCase();
}

export function isAutomated(m) {
  return Boolean(m.bulk) || (m.labels || []).some(l => AUTO_LABELS.includes(l)) || ROBOT.test(address(m.from).split('@')[0]);
}

/**
 * Returns a category key, or 'keep' for mail that only the age rule may touch.
 * The trained model and the fixed rules both vote. When they disagree, the safer answer wins
 * unless the model is very sure.
 */
export function classify(m) {
  if (!isAutomated(m)) return 'keep'; // a person wrote it
  const rule = classifyByRules(m), guess = predict(model(), m), foodSender = FOOD.test('.' + (address(m.from).split('@')[1] || ''));
  let ai = guess.category, p = guess.p;
  // Food and shopping mail read alike. The sender settles it, and an unknown sender gets the longer wait.
  if (ai === 'food' || ai === 'shopping') { p = guess.probs.food + guess.probs.shopping; ai = foodSender || guess.probs.food > 0.9 ? 'food' : 'shopping'; }
  if (ai === rule || p >= 0.9) return ai;
  if (rule === 'keep' || ai === 'keep') return p >= 0.6 ? ai : 'keep';
  return CATEGORIES[ai].days > CATEGORIES[rule].days ? ai : rule;
}

export function classifyByRules(m) {
  if (!isAutomated(m)) return 'keep'; // a person wrote it
  const subject = m.subject || '', text = `${subject} ${m.snippet || ''}`;
  const domain = address(m.from).split('@')[1] || '';
  const promoTab = (m.labels || []).includes('CATEGORY_PROMOTIONS');
  const deal = DEAL.test(subject);

  if (OTP_SUBJECT.test(subject) || OTP_BODY.test(m.snippet || '')) return 'otp';
  if (ORDER.test(subject) && !NOT_ORDER.test(text) && !(promoTab && deal)) return FOOD.test('.' + domain) ? 'food' : 'shopping';
  if (REMINDER.test(subject) && !deal) return 'reminder';
  if (promoTab || (deal && m.bulk)) return 'promo';
  return 'keep';
}

export function isKeptSender(from, keepSenders) {
  const a = address(from), d = a.split('@')[1] || '';
  return keepSenders.some(k => {
    k = k.trim().toLowerCase().replace(/^@/, '');
    return k && (k.includes('@') ? a === k : d === k || d.endsWith('.' + k));
  });
}

/** When a classified message becomes due, in ms. Infinity when its rule is off. */
export function dueAt(category, date, settings) {
  const r = settings.rules[category];
  return r?.on ? date + r.days * DAY : Infinity;
}
