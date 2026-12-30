// Starts Sign in with Vercel.
import { createHash, randomBytes } from 'node:crypto';
import { cookie, isSetUp } from '../_session.js';

export function GET(request: Request) {
  if (!isSetUp()) return new Response("Login isn't set up yet.", { status: 503 });
  const [state, nonce, verifier] = [0, 1, 2].map(() => randomBytes(32).toString('base64url'));
  const query = new URLSearchParams({
    client_id: process.env.VERCEL_APP_CLIENT_ID!,
    redirect_uri: `${new URL(request.url).origin}/api/auth/callback`,
    response_type: 'code', scope: 'openid', state, nonce,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  });
  return new Response(null, { status: 302, headers: {
    location: `https://vercel.com/oauth/authorize?${query}`,
    'set-cookie': cookie('login', `${state}.${nonce}.${verifier}`, 600),
    'cache-control': 'no-store',
  } });
}
