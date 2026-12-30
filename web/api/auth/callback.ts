// Vercel sends the person back here after they sign in.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { cookie, equal, isSetUp, newSession, readCookie } from '../_session.js';

const keys = createRemoteJWKSet(new URL('https://vercel.com/.well-known/jwks'));

const page = (message: string, status: number) => new Response(
  `<!DOCTYPE html><meta name="viewport" content="width=device-width"><title>BackTrack</title><body style="background:#000;color:#f7b93e;font:16px monospace;padding:24px"><p>${message}</p><p><a style="color:inherit" href="/">Back to BackTrack</a></p>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': cookie('login', '', 0) } });

export async function GET(request: Request) {
  if (!isSetUp()) return page("Login isn't set up yet.", 503);
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const [state, nonce, verifier] = readCookie(request, 'login').split('.');
  if (!code || !verifier || !equal(url.searchParams.get('state') ?? '', state)) return page("That login didn't finish. Try again.", 400);
  try {
    const response = await fetch('https://api.vercel.com/login/oauth/token', { method: 'POST', body: new URLSearchParams({
      grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: `${url.origin}/api/auth/callback`,
      client_id: process.env.VERCEL_APP_CLIENT_ID!, client_secret: process.env.VERCEL_APP_CLIENT_SECRET!,
    }) });
    if (!response.ok) throw new Error(`Token request failed: ${response.status}`);
    const { id_token } = await response.json();
    const { payload } = await jwtVerify(id_token, keys, { issuer: 'https://vercel.com', audience: process.env.VERCEL_APP_CLIENT_ID });
    if (payload.nonce !== nonce) throw new Error('Nonce mismatch');
    if (payload.sub !== process.env.OWNER_ID) {
      console.warn('Refused a login from another account', payload.sub);
      return page('This library belongs to someone else.', 403);
    }
  } catch (e) {
    console.error('Login failed', e);
    return page("That login didn't work. Try again.", 502);
  }
  const headers = new Headers({ location: '/', 'cache-control': 'no-store' });
  headers.append('set-cookie', newSession());
  headers.append('set-cookie', cookie('login', '', 0));
  return new Response(null, { status: 302, headers });
}
