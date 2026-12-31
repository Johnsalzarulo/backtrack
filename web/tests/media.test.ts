import { beforeEach, expect, test, vi } from 'vitest';
import { freeName, unsent } from '../src/media.ts';
import { fromPath, toPath } from '../src/mediaNames.ts';
import { tagsIn } from '../src/model.ts';
import { videoOf } from '../src/show.ts';

const blob = vi.hoisted(() => ({ list: vi.fn(), put: vi.fn(), get: vi.fn(async () => ({ statusCode: 200, stream: new Blob(['x']).stream() })), del: vi.fn(), issueSignedToken: vi.fn(async () => ({})), presignUrl: vi.fn(async (_: unknown, o: { pathname: string }) => ({ presignedUrl: `https://files.test/${o.pathname}` })) }));
vi.mock('@vercel/blob', () => blob);
vi.mock('../api/_storage.js', () => ({ folder: 'preview' }));
const { DELETE, GET, POST, PUT } = await import('../api/media.ts');
const { newSession } = await import('../api/_session.ts');

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(process.env, { OWNER_ID: 'owner', VERCEL_APP_CLIENT_ID: 'app', VERCEL_APP_CLIENT_SECRET: 'x', BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_store_secret' });
});
const ask = (query: string, init: RequestInit = {}, cookie = newSession().split(';')[0]) => new Request(`https://x.test/api/media${query}`, { ...init, headers: { cookie, 'content-type': 'application/json' } });
const permit = (pathname: string) => ask('', { method: 'POST', body: JSON.stringify({ type: 'blob.generate-client-token', payload: { pathname, multipart: false, clientPayload: null } }) });

test('only the owner can see, add, or delete files', async () => {
  for (const cookie of ['', `${newSession().split(';')[0]}x`]) {
    expect((await GET(ask('', {}, cookie))).status).toBe(401);
    expect((await GET(ask('?name=a.gif', {}, cookie))).status).toBe(401);
    expect((await GET(ask('?thumb=a.gif', {}, cookie))).status).toBe(401);
    expect((await PUT(ask('?thumb=a.gif', { method: 'PUT', body: 'x' }, cookie))).status).toBe(401);
    expect((await POST(ask('', { method: 'POST', body: '{}' }, cookie))).status).toBe(401);
    expect((await DELETE(ask('?name=a.gif', { method: 'DELETE' }, cookie))).status).toBe(401);
  }
  expect(blob.del).not.toHaveBeenCalled();
  expect(blob.put).not.toHaveBeenCalled();
});

test('lists every page of files', async () => {
  blob.list.mockImplementation(async ({ prefix, cursor }) => (prefix.includes('thumbs') ? { blobs: [{ pathname: 'preview/thumbs/a.gif', size: 9 }], hasMore: false }
    : cursor ? { blobs: [{ pathname: 'preview/media/b.gif', size: 2 }], hasMore: false } : { blobs: [{ pathname: 'preview/media/a.gif', size: 1 }], hasMore: true, cursor: 'c' }));
  expect(await (await GET(ask(''))).json()).toEqual({ folder: 'preview/media/', files: [{ name: 'a.gif', size: 1 }, { name: 'b.gif', size: 2 }], thumbs: ['a.gif'] });
});

test('small pictures are saved and read by name', async () => {
  const save = (name: string, body: string) => PUT(ask(`?thumb=${encodeURIComponent(name)}`, { method: 'PUT', body }));
  expect((await save('Odd #1.gif', 'x')).status).toBe(200);
  expect(blob.put.mock.calls[0][0]).toMatch(/^preview\/thumbs\/[^#]+\.gif$/);
  for (const [name, body] of [['../songs.json', 'x'], ['a.gif', ''], ['a.gif', 'x'.repeat(200_001)]]) expect((await save(name, body)).status).toBe(400);
  expect((await GET(ask('?thumb=a.gif'))).headers.get('content-type')).toBe('image/jpeg');
  blob.get.mockResolvedValueOnce(null as never);
  expect((await GET(ask('?thumb=a.gif'))).status).toBe(404);
});

test('files can only go in the media folder', async () => {
  expect((await POST(permit('preview/media/a.gif'))).status).toBe(200);
  for (const path of ['preview/songs.json', 'live/media/a.gif', 'preview/media/../songs.gif', 'preview/media/a.html', 'preview/media/.gif']) expect((await POST(permit(path))).status).toBe(400);
  expect((await DELETE(ask(`?name=${encodeURIComponent('../songs.json')}`, { method: 'DELETE' }))).status).toBe(400);
  expect((await GET(ask(`?name=${encodeURIComponent('../songs.json')}`))).status).toBe(400);
});

test('new files get a name of their own', () => {
  const taken = new Set(['image.gif', 'image 2.gif']);
  expect(freeName('image.gif', (n) => taken.has(n))).toBe('image 3.gif');
  expect(freeName('new.gif', (n) => taken.has(n))).toBe('new.gif');
});

test('a file deleted on another device is not sent back', () => {
  expect(unsent(['a', 'b', 'c'], new Set(['a']), new Set(['a', 'b']))).toEqual(['c']);
});

test('added videos play in a set, with their own settings', () => {
  const item = { id: '1', kind: 'video' as const };
  const came = [{ title: 'Milk', file: 'Milk.mp4', volume: 50 }];
  expect(videoOf({ ...item, ref: 'Milk', video: { loop: true } }, came)).toEqual({ title: 'Milk', file: 'Milk.mp4', volume: 50, loop: true });
  expect(videoOf({ ...item, ref: 'my cat.mov' }, came)).toEqual({ title: 'my cat', file: 'my cat.mov', volume: 100 });
  expect(videoOf({ ...item, ref: 'Gone' }, came)).toBeUndefined();
});

test('any file name survives storage', () => {
  for (const name of ['plain cat.gif', 'tést & 50% #1 (a+b)?.gif', '日本 😀 ~7e.mp4', 'ross my marriage is over.mp4']) {
    expect(fromPath(toPath(name))).toBe(name);
    expect(toPath(name)).toMatch(/^[a-z0-9 ._~-]+$/);
  }
});

test('typed tags are split at commas and tidied', () => {
  expect(tagsIn(' Sad, #Night drive ,, ')).toEqual(['sad', 'night drive']);
  expect(tagsIn(' , ')).toEqual([]);
});
