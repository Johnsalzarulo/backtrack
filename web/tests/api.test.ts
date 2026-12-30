import { beforeEach, expect, test, vi } from 'vitest';
import type { Change, SharedLibrary } from '../src/sync.ts';

let file: { library: SharedLibrary; etag: string | null };
let interrupt: (() => void) | null;
vi.mock('../api/_storage.js', () => ({
  read: async () => structuredClone(file),
  write: async (library: SharedLibrary, etag: string | null) => {
    interrupt?.(); interrupt = null;
    if (etag !== file.etag) return false;
    file = { library, etag: `${Number(file.etag ?? 0) + 1}` };
    return true;
  },
}));
const { POST } = await import('../api/library.ts');
const { newSession } = await import('../api/_session.ts');
const { GET: callback } = await import('../api/auth/callback.ts');
const { GET: login } = await import('../api/auth/login.ts');

beforeEach(() => {
  file = { library: {}, etag: null };
  interrupt = null;
  Object.assign(process.env, { OWNER_ID: 'owner', VERCEL_APP_CLIENT_ID: 'app', VERCEL_APP_CLIENT_SECRET: 'x' });
});
const change = (id: string): Change => ({ id, baseRev: 0, updatedAt: 1, song: { id, title: id, key: '', bpm: 90, countIn: 1, kit: '', pad: '', bass: '', visuals: {}, progressions: [], sections: [], unused: [] } });
const ask = (cookie: string, body: unknown = { changes: [change('a')] }, type = 'application/json') =>
  POST(new Request('https://x.test/api/library', { method: 'POST', headers: { cookie, 'content-type': type }, body: JSON.stringify(body) }));
const session = () => newSession().split(';')[0];

test('saves for the owner', async () => {
  const response = await ask(session());
  expect(response.status).toBe(200);
  expect((await response.json()).songs[0]).toMatchObject({ id: 'a', rev: 1 });
});

test('keeps everyone else out', async () => {
  expect((await ask('')).status).toBe(401);
  expect((await ask(`${session()}x`)).status).toBe(401);
  const forged = session().replace(/\d{13}/, '9999999999999');
  expect((await ask(forged)).status).toBe(401);
  const mine = session();
  process.env.OWNER_ID = 'someone else';
  expect((await ask(mine)).status).toBe(401);
  expect(file.etag).toBeNull();
});

test('refuses forged forms and bad data', async () => {
  expect((await ask(session(), {}, 'text/plain')).status).toBe(415);
  expect((await ask(session(), { changes: [{ id: 'a' }] })).status).toBe(400);
});

test('two devices saving at once both get in', async () => {
  interrupt = () => { file = { library: { b: { ...change('b'), rev: 1 } }, etag: '7' }; };
  const { songs } = await (await ask(session())).json();
  expect(songs.map((s: { id: string }) => s.id).sort()).toEqual(['a', 'b']);
});

test('login needs a matching state', async () => {
  const started = login(new Request('https://x.test/api/auth/login'));
  expect(started.headers.get('location')).toContain('redirect_uri=https%3A%2F%2Fx.test%2Fapi%2Fauth%2Fcallback');
  const cookie = started.headers.get('set-cookie')!.split(';')[0];
  const response = await callback(new Request('https://x.test/api/auth/callback?code=1&state=wrong', { headers: { cookie } }));
  expect(response.status).toBe(400);
  expect(response.headers.get('set-cookie')).not.toContain('session=');
});

test('is off until it is set up', async () => {
  delete process.env.OWNER_ID;
  expect((await ask('')).status).toBe(503);
  expect(login(new Request('https://x.test/')).status).toBe(503);
});
