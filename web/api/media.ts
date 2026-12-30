// Images and videos shared between devices. The files go straight between the
// browser and Vercel Blob; this only hands out short-lived permission.
import { del, get, issueSignedToken, list, presignUrl, put } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import type { HandleUploadBody } from '@vercel/blob/client';
import { fromPath, toPath } from '../src/mediaNames.js';
import { isOwner, isSetUp } from './_session.js';
import { folder } from './_storage.js';

const PLACE = `${folder}/media/`;
const THUMBS = `${folder}/thumbs/`; // small pictures of them, all JPEG
const LARGEST_THUMB = 200_000;
const LARGEST = 2 * 1024 ** 3;
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const refuse = (request: Request) => (!isSetUp() ? answer({ error: 'not set up' }, 503) : !isOwner(request) ? answer({ error: 'not logged in' }, 401) : null);
export const isName = (name: unknown): name is string => typeof name === 'string' && name.length < 300 && !/[/\\\u0000-\u001f]/.test(name) && /[^.]\.(gif|png|jpe?g|webp|mp4|mov|m4v|webm)$/i.test(name);

async function listAll(prefix: string) {
  const files: { name: string; size: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor });
    files.push(...page.blobs.map((b) => ({ name: fromPath(b.pathname.slice(prefix.length)), size: b.size })));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return files;
}

// Every shared file. ?name= gives a link to download one, and ?thumb= its small picture.
export async function GET(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  const query = new URL(request.url).searchParams;
  const thumb = query.get('thumb');
  if (thumb !== null) {
    if (!isName(thumb)) return answer({ error: 'bad request' }, 400);
    const file = await get(THUMBS + toPath(thumb), { access: 'private' });
    if (file?.statusCode !== 200) return answer({ error: 'not found' }, 404);
    return new Response(file.stream, { headers: { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });
  }
  const name = query.get('name');
  if (name !== null) {
    if (!isName(name)) return answer({ error: 'bad request' }, 400);
    const pathname = PLACE + toPath(name);
    const validUntil = Date.now() + 3_600_000;
    const token = await issueSignedToken({ pathname, operations: ['get'], validUntil });
    return answer({ url: (await presignUrl(token, { operation: 'get', pathname, access: 'private', validUntil })).presignedUrl });
  }
  const [files, thumbs] = await Promise.all([listAll(PLACE), listAll(THUMBS)]);
  return answer({ folder: PLACE, files, thumbs: thumbs.map((t) => t.name) });
}

// Permission to upload one file. A shared file is never replaced.
export async function POST(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  // A form on another site can't send JSON, so this blocks forged requests.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return answer({ error: 'not JSON' }, 415);
  const body = (await request.json().catch(() => null)) as HandleUploadBody | null;
  const path = body?.type === 'blob.generate-client-token' && body.payload?.pathname;
  if (!body || typeof path !== 'string' || !path.startsWith(PLACE) || !isName(fromPath(path.slice(PLACE.length))) || path !== PLACE + toPath(fromPath(path.slice(PLACE.length)))) return answer({ error: 'bad request' }, 400);
  return answer(await handleUpload({
    body, request,
    onBeforeGenerateToken: async () => ({ allowedContentTypes: ['image/*', 'video/*'], maximumSizeInBytes: LARGEST, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 3 * 3_600_000 }),
  }));
}

// Saves a small picture. Other sites can't send a PUT here.
export async function PUT(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  const name = new URL(request.url).searchParams.get('thumb');
  const body = await request.arrayBuffer();
  if (!isName(name) || !body.byteLength || body.byteLength > LARGEST_THUMB) return answer({ error: 'bad request' }, 400);
  await put(THUMBS + toPath(name), body, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true });
  return answer({ ok: true });
}

export async function DELETE(request: Request) {
  const refused = refuse(request);
  if (refused) return refused;
  const name = new URL(request.url).searchParams.get('name');
  if (!isName(name)) return answer({ error: 'bad request' }, 400);
  await del([PLACE + toPath(name), THUMBS + toPath(name)]);
  return answer({ ok: true });
}
