// The parts of Google sign-in that the PC and phone apps share.

export const SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export class AuthError extends Error {}

export function parseClientFile(text) {
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('That file is not valid JSON. Choose the file Google gave you.'); }
  if (j.web) throw new Error('That key is for a web app. In Google Cloud, create one with the type "Desktop app".');
  const c = j.installed;
  if (!c?.client_id || !c?.client_secret) throw new Error('That file is not a Google desktop key. It should start with "installed".');
  return { id: c.client_id, secret: c.client_secret };
}

async function tokenCall(params) {
  const res = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(30000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (j.error === 'invalid_grant') throw new AuthError('Google signed this account out. Connect it again.');
    if (res.status >= 500) throw new Error('Google sign-in is unavailable right now.');
    throw new AuthError(`Google sign-in failed: ${j.error_description || j.error || res.status}`);
  }
  return j;
}

export async function refresh(client, token) {
  const j = await tokenCall({ client_id: client.id, client_secret: client.secret, refresh_token: token, grant_type: 'refresh_token' });
  return { access: j.access_token, expires: Date.now() + j.expires_in * 1000 };
}

/** Trades the code from Google's page for a lasting sign-in. */
export async function exchange(client, code, verifier, redirect) {
  const j = await tokenCall({ client_id: client.id, client_secret: client.secret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect });
  if (!String(j.scope).split(' ').includes(SCOPE)) throw new Error('Gmail access was not ticked on the Google page. Connect again and tick the Gmail box.');
  if (!j.refresh_token) throw new Error('Google did not return a lasting sign-in. Try connecting again.');
  return { access: j.access_token, refresh: j.refresh_token, expires: Date.now() + j.expires_in * 1000 };
}

export const authUrl = (client, { redirect, state, challenge }) => 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: client.id, redirect_uri: redirect, response_type: 'code', scope: SCOPE, state,
  code_challenge: challenge, code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent',
});
