// Temporary: tries real storage on a preview. Not for main.
import { put } from '@vercel/blob/client';
import { toPath } from '../src/mediaNames.js';
import { newSession } from './_session.js';
import { DELETE, GET as READ, POST } from './media.js';

async function run(name: string) {
  if (process.env.VERCEL_ENV !== 'preview') return { off: true };
  process.env.VERCEL_APP_CLIENT_ID ??= 'check'; process.env.VERCEL_APP_CLIENT_SECRET ??= crypto.randomUUID();
  const cookie = newSession().split(';')[0];
  const ask = (path: string, init: RequestInit = {}) => new Request(`https://x.test/api/media${path}`, { ...init, headers: { cookie, 'content-type': 'application/json' } });
  const out: Record<string, unknown> = {};
  const step = async (label: string, f: () => Promise<unknown>) => { try { out[label] = await f(); } catch (e) { out[label] = `THREW ${(e as Error).name}: ${(e as Error).message}`; } };
  const pathname = `preview/media/${toPath(name)}`;
  const upload = async (bytes: Uint8Array<ArrayBuffer>, multipart = false) => {
    const permit = await (await POST(ask('', { method: 'POST', body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, multipart, clientPayload: null } }) }))).json();
    return (await put(pathname, new Blob([bytes], { type: 'image/gif' }), { access: 'private', token: permit.clientToken, contentType: 'image/gif', multipart })).pathname;
  };
  const q = `?name=${encodeURIComponent(name)}`;
  await step('upload', () => upload(new Uint8Array(5000)));
  await step('upload again refused', () => upload(new Uint8Array(6000)));
  await step('list', async () => (await READ(ask(''))).json());
  await step('download', async () => {
    const { url } = await (await READ(ask(q))).json();
    const r = await fetch(url, { headers: { origin: 'https://backtrack-alpha.vercel.app' } });
    return { status: r.status, bytes: (await r.arrayBuffer()).byteLength, type: r.headers.get('content-type'), cors: r.headers.get('access-control-allow-origin'), host: new URL(url).host.replace(/^[^.]+/, '*') };
  });
  await step('delete', async () => (await DELETE(ask(q, { method: 'DELETE' }))).status);
  await step('multipart', () => upload(new Uint8Array(9_000_000), true));
  await step('list again', async () => (await READ(ask(''))).json());
  await step('delete again', async () => (await DELETE(ask(q, { method: 'DELETE' }))).status);
  await step('empty', async () => (await READ(ask(''))).json());
  return out;
}
export { handler as GET };
async function handler() { return Response.json({ spaces: await run('white lotus i am.mp4'), odd: await run('tést & 50% #1 (a+b)?.gif') }); }
