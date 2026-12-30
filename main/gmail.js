import { termQuery } from './tags.js';
import { refresh, AuthError } from './oauth.js';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const RECEIVED = '-in:sent -in:drafts -in:chats -in:spam -in:trash';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Google allows each Gmail 6,000 units a minute. A burst plus a minute of refill stays just under that.
const PER_SECOND = 90, BURST = 500, COST = { get: 20, list: 5, modify: 50 };

/** Spreads requests out so that Google never has to refuse them. One per Gmail account, shared by everything that reads it. */
export class Pace {
  constructor() { Object.assign(this, { free: BURST, at: Date.now(), pausedUntil: 0, refusals: 0 }); }
  async take(units) {
    const now = Date.now();
    this.free = Math.min(BURST, this.free + Math.max(0, now - this.at) / 1000 * PER_SECOND) - units;
    this.at = now;
    if (this.free < 0) await sleep(-this.free / PER_SECOND * 1000);
    while (this.pausedUntil > Date.now()) await sleep(this.pausedUntil - Date.now() + Math.random() * 1500);
  }
  /** Google said to slow down. Requests already on their way count as one refusal. False once it has gone on too long. */
  refused() {
    if (this.pausedUntil > Date.now()) return true;
    this.pausedUntil = Date.now() + Math.min(60000, 2000 * 2 ** this.refusals);
    return ++this.refusals <= 14;
  }
}

/** Gmail access for one account. Never calls a permanent-delete endpoint. */
export class Gmail {
  constructor(client, tokens, onTokens = () => {}, pace = new Pace()) {
    Object.assign(this, { client, tokens, onTokens, pace });
  }

  async token() {
    if (this.tokens.expires - 60000 > Date.now()) return this.tokens.access;
    this.refreshing ??= refresh(this.client, this.tokens.refresh)
      .then(t => { this.tokens = { ...this.tokens, ...t }; this.onTokens(this.tokens); })
      .finally(() => { this.refreshing = null; });
    await this.refreshing;
    return this.tokens.access;
  }

  async call(path, { method = 'GET', body, cost = COST.list, tries = 4 } = {}) {
    for (let attempt = 0; ; attempt++) {
      await this.pace.take(cost);
      let res;
      try {
        res = await fetch(API + path, {
          method,
          headers: { authorization: `Bearer ${await this.token()}`, ...(body && { 'content-type': 'application/json' }) },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(30000),
        });
      } catch (e) {
        if (e instanceof AuthError) throw e;
        if (attempt >= tries) throw new Error('Could not reach Gmail. Check your internet connection and try again.');
        await sleep(Math.min(30000, 1000 * 2 ** attempt));
        continue;
      }
      if (res.ok) this.pace.refusals = 0;
      if (res.ok) return res.status === 204 ? null : res.json().catch(() => null);
      const text = await res.text();
      if (res.status === 404) return null;
      if (res.status === 401) {
        if (attempt < 1) { this.tokens.expires = 0; continue; }
        throw new AuthError('Google signed this account out. Connect it again.');
      }
      const limited = res.status === 429 || (res.status === 403 && /rate.?limit|quota/i.test(text));
      if (limited) {
        // Being told to slow down is normal for a big inbox, so it is waited out and not counted as a failure.
        if (this.pace.refused()) { attempt--; continue; }
        throw new Error('Google is limiting this Gmail right now. Try again in an hour.');
      }
      if (res.status >= 500 && attempt < 7) { await sleep(Math.min(60000, 1000 * 2 ** attempt) + Math.random() * 500); continue; }
      let message = text;
      try { message = JSON.parse(text).error.message; } catch {}
      throw new Error(`Gmail refused the request (${res.status}): ${message.slice(0, 300)}`);
    }
  }

  async list(q, spam = false, label = '') {
    const out = [];
    let page = '';
    do {
      const p = new URLSearchParams({ q, maxResults: '500', includeSpamTrash: String(spam) });
      if (label) p.set('labelIds', label);
      if (page) p.set('pageToken', page);
      const r = await this.call(`/messages?${p}`);
      out.push(...(r?.messages || []).map(({ id, threadId }) => ({ id, threadId })));
      page = r?.nextPageToken;
    } while (page);
    return out;
  }

  async profile() { return (await this.call('/profile')).emailAddress; }
  async starredThreads() { return new Set((await this.list('is:starred', true)).map(m => m.threadId)); }
  search(terms) { return this.list(`${termQuery(terms)} ${RECEIVED}`); }
  listLabel(id) { return this.list('', false, id); }
  listSpam() { return this.list('in:spam', true); }
  listSince(ts) { return this.list(`after:${Math.floor(ts / 1000)} ${RECEIVED}`); }
  listOlderThan(ts, inbox, keep = []) {
    const senders = keep.map(k => ` -from:${k.replace(/[^\w.@+-]/g, '')}`).join('');
    return this.list(`before:${Math.floor(ts / 1000)} ${inbox ? 'in:inbox' : '-in:inbox'} -is:starred ${RECEIVED}${senders}`);
  }

  /** Milliseconds that opening this many emails takes at Google's speed limit. */
  timeFor(count) { return count * COST.get / PER_SECOND * 1000; }

  async getMeta(id) {
    const p = new URLSearchParams({ format: 'metadata' });
    for (const h of ['From', 'Subject', 'List-Unsubscribe', 'Precedence', 'Auto-Submitted']) p.append('metadataHeaders', h);
    const r = await this.call(`/messages/${id}?${p}`, { cost: COST.get, tries: 10 }); // about four minutes offline
    if (!r) return null;
    const h = Object.fromEntries((r.payload?.headers || []).map(x => [x.name.toLowerCase(), x.value]));
    return {
      id, threadId: r.threadId, labels: r.labelIds || [], date: Number(r.internalDate),
      from: h.from || '', subject: h.subject || '', snippet: r.snippet || '',
      bulk: Boolean(h['list-unsubscribe']) || /bulk|list/i.test(h.precedence || '') || /^auto-/i.test(h['auto-submitted'] || ''),
    };
  }

  async ensureLabels(names) {
    // Gmail treats label names as equal whatever their case.
    const have = new Map((await this.call('/labels')).labels.map(l => [l.name.toLowerCase(), l.id])), out = {};
    for (const name of names.some(n => n.startsWith('Mailstorm/')) ? ['Mailstorm', ...names] : names) {
      const key = name.toLowerCase();
      if (!have.has(key)) have.set(key, (await this.call('/labels', { method: 'POST', body: { name, labelListVisibility: 'labelShow', messageListVisibility: 'show' } })).id);
      out[name] = have.get(key);
    }
    return out;
  }

  modify(ids, addLabelIds, removeLabelIds) {
    return this.call('/messages/batchModify', { method: 'POST', body: { ids, addLabelIds, removeLabelIds }, cost: COST.modify });
  }
}
