import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { authUrl, exchange } from './oauth.js';
export { SCOPE, AuthError, parseClientFile, refresh } from './oauth.js';

/** Browser sign-in with PKCE and a loopback redirect. `open` shows the Google page. */
export function signIn(client, open, timeout = 5 * 60000) {
  const state = randomBytes(24).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  let cancel;
  const result = new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      // Any program on this PC can knock here, so an unreadable address must not crash the app.
      const url = URL.parse(req.url, 'http://127.0.0.1');
      if (url?.pathname !== '/' || url.searchParams.get('state') !== state) return res.writeHead(404).end();
      const page = t => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' })
        .end(`<!doctype html><title>Mailstorm</title><body style="background:#1238e8;color:#fff;font:24px system-ui;display:grid;place-items:center;height:90vh"><p>${t}</p>`);
      const code = url.searchParams.get('code');
      if (!code) { page('Sign-in was cancelled. You can close this tab.'); return finish(new Error('Google sign-in was cancelled.')); }
      try {
        const tokens = await exchange(client, code, verifier, redirect);
        page('Connected. You can close this tab and go back to Mailstorm.');
        finish(null, tokens);
      } catch (e) { page('Something went wrong. Mailstorm has the details.'); finish(e); }
    });
    let redirect;
    const timer = setTimeout(() => finish(new Error('Google sign-in timed out. Try again.')), timeout);
    const finish = (err, tokens) => { clearTimeout(timer); server.close(); err ? reject(err) : resolve(tokens); };
    cancel = () => finish(new Error('Google sign-in was cancelled.'));
    server.on('error', finish);
    server.listen(0, '127.0.0.1', () => {
      redirect = `http://127.0.0.1:${server.address().port}`;
      open(authUrl(client, { redirect, state, challenge: createHash('sha256').update(verifier).digest('base64url') }));
    });
  });
  return { result, cancel: () => cancel() };
}
