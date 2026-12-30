// Who is allowed in: only the Vercel account in OWNER_ID.
import { createHmac, timingSafeEqual } from 'node:crypto';

const DAYS = 180;
const NAME = 'session';

export const isSetUp = () => ['OWNER_ID', 'VERCEL_APP_CLIENT_ID', 'VERCEL_APP_CLIENT_SECRET'].every((k) => process.env[k]);

// Changing the app's client secret in Vercel logs every device out.
const sign = (value: string) => createHmac('sha256', `session:${process.env.VERCEL_APP_CLIENT_SECRET}`).update(value).digest('base64url');

export function equal(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

export const cookie = (name: string, value: string, seconds: number) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;

export function readCookie(request: Request, name: string): string {
  const found = (request.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return found ? found.slice(name.length + 1) : '';
}

export function newSession() {
  const value = `${process.env.OWNER_ID}.${Date.now() + DAYS * 86_400_000}`;
  return cookie(NAME, `${value}.${sign(value)}`, DAYS * 86_400);
}

export function isOwner(request: Request): boolean {
  if (!isSetUp()) return false;
  const [owner, expires, signature] = readCookie(request, NAME).split('.');
  return Boolean(signature) && equal(signature, sign(`${owner}.${expires}`)) && owner === process.env.OWNER_ID && Number(expires) > Date.now();
}
