// One private file holds every song. A second copy is kept for each day, so
// songs can always be read without this app.
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from '@vercel/blob';
import type { SharedLibrary } from '../src/sync.js';

// Test deployments get their own copy, away from the real songs.
export const folder = process.env.VERCEL_ENV === 'production' ? 'live' : 'preview';
const FILE = `${folder}/songs.json`;

export interface Stored { library: SharedLibrary; etag: string | null }

export async function read(): Promise<Stored> {
  let etag: string;
  try {
    ({ etag } = await head(FILE)); // before the contents, so a write in between is caught
  } catch (e) {
    if (e instanceof BlobNotFoundError) return { library: {}, etag: null };
    throw e;
  }
  const file = await get(FILE, { access: 'private', useCache: false });
  if (file?.statusCode !== 200) throw new Error("Couldn't read the songs file");
  return { library: await new Response(file.stream).json(), etag };
}

// Returns false if another device saved in the meantime.
export async function write(library: SharedLibrary, etag: string | null): Promise<boolean> {
  const body = JSON.stringify(library, null, 1);
  const options = { access: 'private', contentType: 'application/json' } as const;
  try {
    await put(FILE, body, { ...options, ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }) });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError) return false;
    if (!etag && (await read()).etag) return false; // another device made the file first
    throw e;
  }
  await put(`${folder}/backups/${new Date().toISOString().slice(0, 10)}.json`, body, { ...options, allowOverwrite: true })
    .catch((e) => console.error('Daily backup failed', e));
  return true;
}
