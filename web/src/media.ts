// Images and videos, kept on this device and found by file name.
import { upload } from '@vercel/blob/client';
import { useSyncExternalStore } from 'react';
import { toPath } from './mediaNames.ts';
import type { Song, Video } from './model.ts';

let opening: Promise<IDBDatabase> | null = null;
const done = <T>(request: IDBRequest<T>) => new Promise<T>((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
function database() {
  opening ??= (() => {
    const request = indexedDB.open('backtrack-media', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    return done(request);
  })();
  return opening;
}
const files = async (mode: IDBTransactionMode) => (await database()).transaction('files', mode).objectStore('files');

// Macs can store accented names in two ways, and capitals vary.
export const keyOf = (name: string) => name.normalize('NFC').toLowerCase();

export const isMedia = (name: string) => /\.(gif|png|jpe?g|webp|mp4|mov|m4v|webm)$/i.test(name);
export const isVideo = (name: string) => /\.(mp4|mov|m4v|webm)$/i.test(name);
export const plainName = (name: string) => name.replace(/\.\w+$/, '');

let have: ReadonlyMap<string, number> = new Map(); // on this device, with sizes
const listeners = new Set<() => void>();
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const announce = () => listeners.forEach((l) => l());
async function refreshMedia() {
  const store = await files('readonly');
  const [names, blobs] = await Promise.all([done(store.getAllKeys()) as Promise<string[]>, done(store.getAll()) as Promise<Blob[]>]);
  have = new Map(names.map((n, i) => [n, blobs[i].size]));
  announce();
}
refreshMedia().catch(() => {});
export const mediaNow = () => ({ have, sharing });
export const useMedia = () => useSyncExternalStore(subscribe, () => have);

export const getMedia = async (name: string): Promise<Blob | undefined> => done((await files('readonly')).get(keyOf(name)));
const keep = async (name: string, blob: Blob) => { await done((await files('readwrite')).put(blob, keyOf(name))); };

// A name for a new file that no other file has. Phones call every photo the same thing.
export function freeName(name: string, taken: (name: string) => boolean) {
  const end = name.match(/\.\w+$/)?.[0] ?? '';
  for (let n = 1; ; n++) {
    const next = n === 1 ? name : `${name.slice(0, name.length - end.length)} ${n}${end}`;
    if (!taken(next)) return next;
  }
}

// Answers with the names the files were saved under.
export async function addMedia(chosen: File[]): Promise<string[]> {
  const names: string[] = [];
  const sizeOf = (name: string) => have.get(keyOf(name)) ?? sharing.files?.get(keyOf(name));
  try {
    for (const file of chosen) {
      const name = freeName(file.name, (n) => { const size = sizeOf(n); return size !== undefined && size !== file.size; });
      names.push(name);
      // Browsers play most .mov files, but only if they aren't called .mov.
      const type = /\.(mov|m4v)$/i.test(name) ? 'video/mp4' : file.type;
      await keep(name, new Blob([await file.arrayBuffer()], { type }));
      have = new Map(have).set(keyOf(name), file.size);
    }
  } finally { await refreshMedia(); }
  const added = new Set(names.map(keyOf));
  setSeen([...seen()].filter((n) => !added.has(n))); // adding a deleted file again shares it again
  shareMedia();
  return names;
}

// Sharing: every file here is uploaded once, and downloaded elsewhere when it's needed.
export interface Sharing {
  state: 'checking' | 'off' | 'login' | 'offline' | 'failed' | 'on';
  files: ReadonlyMap<string, number> | null; // shared files with sizes, once known
  thumbs: ReadonlySet<string>; // shared files that have a small picture
  sending: { name: string; left: number; percent: number } | null;
  getting: { left: number; percent: number } | null;
  error: string;
}
let sharing: Sharing = { state: 'checking', files: null, thumbs: new Set(), sending: null, getting: null, error: '' };
const change = (values: Partial<Sharing>) => { sharing = { ...sharing, ...values }; announce(); };
export const thumbShared = (name: string) => change({ thumbs: new Set(sharing.thumbs).add(name) });
export const useSharing = () => useSyncExternalStore(subscribe, () => sharing);

// Files this device has seen shared. If one is gone later, it was deleted on
// purpose, so it isn't uploaded again.
const SEEN = 'media-shared';
const seen = () => new Set<string>(JSON.parse(localStorage.getItem(SEEN) ?? '[]'));
const setSeen = (names: Iterable<string>) => localStorage.setItem(SEEN, JSON.stringify([...names]));

let folder = '';
async function ask(query = '', init?: RequestInit) {
  const response = await fetch(`/api/media${query}`, { ...init, signal: AbortSignal.timeout(20000) });
  if (response.status === 401) { change({ state: 'login' }); return null; }
  if ([404, 405, 503].includes(response.status)) { change({ state: 'off' }); return null; }
  if (!response.ok) throw new Error(`the server answered ${response.status}`);
  return response.json();
}
async function listShared() {
  const answer = await ask() as { folder: string; files: { name: string; size: number }[]; thumbs?: string[] } | null;
  if (!answer) return false;
  folder = answer.folder;
  const shared = new Map(answer.files.map((f) => [f.name, f.size]));
  setSeen(new Set([...seen(), ...shared.keys()]));
  change({ state: 'on', files: shared, thumbs: new Set(answer.thumbs) });
  return true;
}
const trouble = (e: unknown) => (navigator.onLine ? { state: 'failed' as const, error: (e as Error).message } : { state: 'offline' as const, error: '' });

export const unsent = (here: Iterable<string>, shared: { has(name: string): boolean }, before: { has(name: string): boolean }) =>
  [...here].filter((n) => !shared.has(n) && !before.has(n));

let sending = false;
let again = false;
export async function shareMedia() {
  if (sending) { again = true; return; }
  sending = true;
  try {
    do {
      again = false;
      await refreshMedia();
      if (!(await listShared())) return;
      change({ error: '' });
      const waiting = unsent(have.keys(), sharing.files!, seen());
      if (!waiting.length) continue;
      let failed: unknown = null; // one bad file doesn't hold up the rest
      for (const [i, name] of waiting.entries()) {
        const blob = await getMedia(name);
        if (!blob) continue; // deleted meanwhile
        const left = waiting.length - i;
        change({ sending: { name, left, percent: 0 } });
        try {
          await upload(folder + toPath(name), blob, {
            access: 'private', handleUploadUrl: '/api/media', contentType: blob.type || undefined, multipart: blob.size > 20_000_000,
            // The last of these can come after the upload is over.
            onUploadProgress: ({ percentage }) => { if (sharing.sending?.name === name) change({ sending: { name, left, percent: Math.round(percentage) } }); },
          });
        } catch (e) {
          if (!navigator.onLine) throw e;
          failed = new Error(`${name}: ${(e as Error).message}`);
          continue;
        }
        setSeen(seen().add(name));
        change({ files: new Map(sharing.files).set(name, blob.size) });
      }
      if (failed) throw failed;
    } while (again);
  } catch (e) {
    change(trouble(e));
  } finally {
    sending = false;
    change({ sending: null });
  }
}

// Shares a file again after it was deleted on another device.
export function shareAgain(name: string) {
  const names = seen();
  names.delete(name);
  setSeen(names);
  return shareMedia();
}

// Downloads the files that aren't on this device yet, three at a time.
const coming = new Map<string, Promise<void>>();
let [wantedBytes, gotBytes] = [0, 0];
const progress = () => change({ getting: coming.size ? { left: coming.size, percent: Math.floor((gotBytes / Math.max(1, wantedBytes)) * 100) } : null });
let lanes = 0;
const queue: (() => void)[] = [];

export async function fetchMedia(names: string[]) {
  await refreshMedia();
  try {
    if (names.some((n) => !have.has(keyOf(n)) && !sharing.files?.has(keyOf(n))) && !(await listShared())) return;
  } catch (e) { change(trouble(e)); return; }
  await Promise.all(names.map(keyOf).map((name) => {
    const size = sharing.files?.get(name);
    if (have.has(name) || size === undefined) return;
    if (!coming.has(name)) {
      wantedBytes += size;
      coming.set(name, download(name, size).catch((e) => change(trouble(e))).finally(() => {
        coming.delete(name);
        if (!coming.size) [wantedBytes, gotBytes] = [0, 0];
        progress();
      }));
      progress();
    }
    return coming.get(name);
  }));
}

async function download(name: string, size: number) {
  if (lanes >= 3) await new Promise<void>((go) => queue.push(go)); else lanes++;
  let got = 0;
  try {
    const link = await ask(`?name=${encodeURIComponent(name)}`) as { url: string } | null;
    if (!link) return;
    const response = await fetch(link.url);
    if (!response.ok || !response.body) throw new Error(`${name}: ${response.status}`);
    const parts: Uint8Array<ArrayBuffer>[] = [];
    const reader = response.body.getReader();
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      parts.push(read.value);
      got += read.value.length;
      gotBytes += read.value.length;
      progress();
    }
    if (got !== size) throw new Error(`${name} didn't download completely`);
    await keep(name, new Blob(parts, { type: response.headers.get('content-type') ?? '' }));
    have = new Map(have).set(name, size);
    announce();
  } finally {
    const next = queue.shift();
    if (next) next(); else lanes--;
  }
}

// Shared files are deleted first, so a failure leaves the copy here alone.
export async function deleteMedia(name: string) {
  if (sharing.files?.has(name)) {
    if (!(await ask(`?name=${encodeURIComponent(name)}`, { method: 'DELETE' }))) throw new Error('Log in to delete a shared file');
    const files = new Map(sharing.files);
    files.delete(name);
    change({ files, thumbs: new Set([...sharing.thumbs].filter((n) => n !== name)) });
  }
  await done((await files('readwrite')).delete(name));
  await refreshMedia();
}

export const sizeText = (bytes: number) => (bytes < 950_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(bytes < 9_950_000 ? 1 : 0)} MB`);

export const songMedia = (song: Song) => song.sections.flatMap(({ visuals: v }) => [...(v.visuals ?? []), ...(v.videoClip ? [v.videoClip] : [])]);
export const neededMedia = (songs: Song[], videos: Video[]) => [...new Map([...songs.flatMap(songMedia), ...videos.map((v) => v.file)].map((n) => [keyOf(n), n])).values()];

// A still image or a GIF. Canvases can't play GIFs, so the frames are read one
// at a time. Browsers without a frame reader show the first one.
export class Picture {
  frame: ImageBitmap | VideoFrame | null = null;
  private next: { image: VideoFrame; index: number } | null = null;
  private decoder: ImageDecoder | null = null;
  private due = 0;
  private reading = false;
  private closed = false;

  async load(blob: Blob) {
    if (blob.type === 'image/gif' && 'ImageDecoder' in window) {
      this.decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type });
      await this.decoder.completed;
      await this.read(0);
      this.swap(performance.now());
    } else this.frame = await createImageBitmap(blob);
    if (this.closed) this.close();
  }

  private async read(index: number) {
    this.reading = true;
    try { this.next = { image: (await this.decoder!.decode({ frameIndex: index })).image, index }; } catch { /* keep showing the last frame */ }
    if (this.closed) this.close();
    this.reading = false;
  }

  private swap(now: number) {
    if (!this.next || !this.decoder) return;
    const { image, index } = this.next;
    this.frame?.close();
    this.frame = image;
    this.next = null;
    const wait = Math.max(20, (image.duration ?? 100000) / 1000);
    this.due = now - this.due > wait ? now + wait : this.due + wait;
    const count = this.decoder.tracks.selectedTrack?.frameCount ?? 1;
    if (count > 1) this.read((index + 1) % count);
  }

  current() {
    const now = performance.now();
    if (this.next && !this.reading && now >= this.due) this.swap(now);
    return this.frame;
  }

  close() {
    this.closed = true;
    this.frame?.close(); this.next?.image.close(); this.decoder?.close();
    this.frame = this.next = this.decoder = null;
  }
}
