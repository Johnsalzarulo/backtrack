// Small pictures of images and videos, for choosing by eye. A device that has a
// file makes one and shares it, so phones can show files they haven't downloaded.
import { useEffect, useRef, useState } from 'react';
import { getMedia, isVideo, keyOf, mediaNow, subscribe, thumbShared, useMedia, useSharing } from './media.ts';

const WIDTH = 240;
const done = <T,>(request: IDBRequest<T>) => new Promise<T>((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
let opening: Promise<IDBDatabase> | null = null;
function store(mode: IDBTransactionMode) {
  opening ??= (() => {
    const request = indexedDB.open('backtrack-thumbs', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('thumbs');
    return done(request);
  })();
  return opening.then((db) => db.transaction('thumbs', mode).objectStore('thumbs'));
}

// A frame a little way in, because many videos start on black.
async function videoFrame(blob: Blob): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.src = URL.createObjectURL(blob);
  await new Promise<void>((ok, fail) => {
    const timer = setTimeout(() => fail(new Error('too slow')), 10_000);
    video.onerror = () => { clearTimeout(timer); fail(new Error("can't be opened")); };
    video.onloadeddata = () => { video.currentTime = Math.min(2, video.duration / 4); };
    video.onseeked = () => { clearTimeout(timer); ok(); };
  }).catch((e) => { letGo(video); throw e; });
  return video;
}
const letGo = (video: HTMLVideoElement) => { URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); };

async function make(name: string): Promise<Blob> {
  const blob = await getMedia(name);
  if (!blob) throw new Error('not here');
  const source = isVideo(name) ? await videoFrame(blob) : await createImageBitmap(blob);
  const [w, h] = source instanceof HTMLVideoElement ? [source.videoWidth, source.videoHeight] : [source.width, source.height];
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = Math.max(1, Math.min(WIDTH * 2, Math.round((WIDTH * h) / w)));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (source instanceof HTMLVideoElement) letGo(source); else source.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('no picture'))), 'image/jpeg', 0.7));
}

// Two at a time, so making a lot of them doesn't slow everything else.
let busy = 0;
const queue: (() => void)[] = [];
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= 2) await new Promise<void>((go) => queue.push(go)); else busy++;
  try { return await work(); } finally { const next = queue.shift(); if (next) next(); else busy--; }
}

const found = new Map<string, Promise<Blob | null>>();
function find(name: string): Promise<Blob | null> {
  const { have, sharing } = mediaNow();
  const size = have.get(name) ?? sharing.files?.get(name);
  const key = `${name}|${size}`; // a new file with an old name gets a new picture
  if (!found.has(key)) {
    const looking = inTurn(async () => {
      const saved = await done<Blob | undefined>((await store('readonly')).get(key));
      if (saved) return saved;
      let blob: Blob;
      if (have.has(name)) blob = await make(name);
      else if (sharing.thumbs.has(name)) {
        const response = await fetch(`/api/media?thumb=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(20_000) });
        if (!response.ok) throw new Error(String(response.status));
        blob = await response.blob();
      } else return null;
      await done((await store('readwrite')).put(blob, key));
      return blob;
    }).catch(() => null);
    found.set(key, looking);
    looking.then((b) => { if (!b) found.delete(key); }); // try again next time
  }
  return found.get(key)!;
}

// Shares the pictures other devices can't make for themselves. Not during a show.
const failed = new Set<string>();
let sharingThumbs = false;
async function shareThumbs() {
  if (sharingThumbs) return;
  sharingThumbs = true;
  try {
    for (const name of mediaNow().have.keys()) {
      const { sharing } = mediaNow();
      if (sharing.state !== 'on' || sharing.sending || location.hash.startsWith('#/show')) return;
      if (!sharing.files?.has(name) || sharing.thumbs.has(name) || failed.has(name)) continue;
      const blob = await find(name);
      if (!blob) { failed.add(name); continue; }
      const response = await fetch(`/api/media?thumb=${encodeURIComponent(name)}`, { method: 'PUT', body: blob, signal: AbortSignal.timeout(20_000) });
      if (!response.ok) { failed.add(name); continue; }
      thumbShared(name);
    }
  } catch { /* offline: next time something changes */ } finally { sharingThumbs = false; }
}

// Checks again a moment after anything about the files changes.
export function keepThumbsShared() {
  let timer = 0;
  subscribe(() => { clearTimeout(timer); timer = window.setTimeout(shareThumbs, 1500); });
}

export function Thumb({ name }: { name: string }) {
  const key = keyOf(name);
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState('');
  const here = useMedia().get(key);
  const { files, thumbs } = useSharing();
  const [size, shared] = [here ?? files?.get(key), thumbs.has(key)];
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); watch.disconnect(); } }, { rootMargin: '300px' });
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!near || size === undefined) return;
    let made = '';
    let gone = false;
    find(key).then((blob) => { if (blob && !gone) setUrl(made = URL.createObjectURL(blob)); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); setUrl(''); };
  }, [near, key, size, here !== undefined, shared]);
  return <span className="thumb" ref={box}>{url ? <img src={url} alt="" /> : <span aria-hidden="true">{size === undefined ? '?' : '…'}</span>}{isVideo(name) && <span className="film" aria-label="video">▶</span>}</span>;
}
