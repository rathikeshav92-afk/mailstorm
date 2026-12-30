// Custom tags: a Gmail label put on every received email that contains one of the tag's terms.
const RESERVED = /^(inbox|spam|trash|sent|drafts?|starred|important|unread|chats?|scheduled|snoozed|all mail|bin|category.*|mailstorm(\/.*)?)$/i;

export function checkTag({ name, terms }) {
  name = String(name ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 40) throw new Error('Give the tag a name of up to 40 characters.');
  if (/[/\\"^]/.test(name)) throw new Error('A tag name cannot contain / \\ " or ^.');
  if (RESERVED.test(name)) throw new Error(`Gmail already uses the name "${name}". Choose another.`);
  terms = [...new Set((terms || []).map(t => String(t).toLowerCase().replace(/["{}()]/g, ' ').trim().replace(/\s+/g, ' ')).filter(Boolean))];
  if (!terms.length) throw new Error('Add at least one term to look for.');
  if (terms.length > 30) throw new Error('Use up to 30 terms for one tag.');
  const short = terms.find(t => t.length < 2 || t.length > 80 || !/[\p{L}\p{N}]/u.test(t));
  if (short) throw new Error(`"${short}" cannot be searched. Use terms of 2 to 80 characters.`);
  return { name, terms };
}

/** Gmail search text that matches any one of the terms. Quotes stop a term acting as an operator. */
export const termQuery = terms => `{${terms.map(t => /^[\p{L}\p{N}]+$/u.test(t) ? t : `"${t}"`).join(' ')}}`;

/** Labels matching mail and returns every tagged id, so that cleanups can leave it alone. */
export async function syncTags(mail, data, tags) {
  const safe = new Set();
  data.tagCounts = {};
  if (!tags.length) return safe;
  const labels = await mail.ensureLabels(tags.map(t => t.name));
  for (const t of tags) {
    const label = labels[t.name], have = new Set((await mail.listLabel(label)).map(m => m.id));
    const missing = (await mail.search(t.terms)).map(m => m.id).filter(id => !have.has(id));
    for (let i = 0; i < missing.length; i += 1000) await mail.modify(missing.slice(i, i + 1000), [label], []);
    for (const id of [...have, ...missing]) safe.add(id);
    data.tagCounts[t.name] = have.size + missing.length;
  }
  return safe;
}
