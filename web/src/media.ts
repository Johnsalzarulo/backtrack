// Images and videos, kept on this device and found by file name.
import { useSyncExternalStore } from 'react';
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

let have: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
export async function refreshMedia() {
  have = new Set((await done((await files('readonly')).getAllKeys())) as string[]);
  listeners.forEach((l) => l());
}
refreshMedia().catch(() => {});
export const useMedia = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => have);

export const getMedia = async (name: string): Promise<Blob | undefined> => done((await files('readonly')).get(keyOf(name)));

export async function addMedia(chosen: File[]) {
  for (const file of chosen) {
    // Browsers play most .mov files, but only if they aren't called .mov.
    const type = /\.(mov|m4v)$/i.test(file.name) ? 'video/mp4' : file.type;
    const blob = new Blob([await file.arrayBuffer()], { type });
    await done((await files('readwrite')).put(blob, keyOf(file.name)));
  }
  await refreshMedia();
}

export const songMedia = (song: Song) => song.sections.flatMap(({ visuals: v }) => [...(v.visuals ?? []), ...(v.videoClip ? [v.videoClip] : [])]);
export const isMedia = (name: string) => /\.(gif|png|jpe?g|webp|mp4|mov|m4v|webm)$/i.test(name);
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
