// Takes a device's changes and answers with every song.
import { applyChanges } from '../src/sync.js';
import type { Change } from '../src/sync.js';
import { isOwner, isSetUp, newSession } from './_session.js';
import { read, write } from './_storage.js';

const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });

const isChange = (c: Change) => typeof c?.id === 'string' && Number.isInteger(c.baseRev) && c.baseRev >= 0 && typeof c.updatedAt === 'number'
  && c.song?.id === c.id && ('items' in c.song ? Array.isArray(c.song.items) : Array.isArray(c.song.sections) && Array.isArray(c.song.progressions));

export async function POST(request: Request) {
  if (!isSetUp()) return answer({ error: 'not set up' }, 503);
  if (!isOwner(request)) return answer({ error: 'not logged in' }, 401);
  // A form on another site can't send JSON, so this blocks forged requests.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return answer({ error: 'not JSON' }, 415);
  const changes = (await request.json().catch(() => null))?.changes;
  if (!Array.isArray(changes) || !changes.every(isChange)) return answer({ error: 'bad request' }, 400);
  for (let attempt = 0; attempt < 5; attempt++) {
    const stored = await read();
    const { library, changed } = applyChanges(stored.library, changes);
    if (!changed || await write(library, stored.etag)) return answer({ songs: Object.values(library) }, 200, { 'set-cookie': newSession() });
  }
  return answer({ error: 'busy' }, 409);
}
