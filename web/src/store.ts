// Songs live in this device's database. Every change is saved as it happens.
import { useSyncExternalStore } from 'react';
import { tidy } from './model.ts';
import type { Library, Song } from './model.ts';

interface Saved { id: string; song: Song; updatedAt: number; deleted?: boolean }
export interface Version { n?: number; songId: string; savedAt: number; song: Song }

const VERSION_GAP = 10 * 60 * 1000; // one history entry per ten minutes of editing

let db: IDBDatabase;
const done = <T>(request: IDBRequest<T>) => new Promise<T>((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
const table = (name: 'songs' | 'versions', mode: IDBTransactionMode = 'readwrite') => db.transaction(name, mode).objectStore(name);

let library: Library;
let songs: Song[] = [];
let saveError = '';
const listeners = new Set<() => void>();
const undo = new Map<string, Song[]>();
const lastVersion = new Map<string, number>();
let lastEdit = { id: '', tag: '', at: 0 };

let snapshot = { songs, saveError };
function announce() {
  songs = [...songs].sort((a, b) => a.title.localeCompare(b.title));
  snapshot = { songs, saveError };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStore = () => useSyncExternalStore(subscribe, () => snapshot);
export const getLibrary = () => library;

export async function open() {
  const request = indexedDB.open('backtrack', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('songs', { keyPath: 'id' });
    request.result.createObjectStore('versions', { keyPath: 'n', autoIncrement: true }).createIndex('songId', 'songId');
  };
  db = await done(request);
  const response = await fetch('/library.json');
  if (!response.ok) throw new Error(`library.json: ${response.status}`);
  library = await response.json();
  const saved = new Map((await done<Saved[]>(table('songs', 'readonly').getAll())).map((s) => [s.id, s]));
  // Songs that came with the app are added once, and stay deleted if deleted.
  for (const song of library.songs) if (!saved.has(song.id)) { const s = { id: song.id, song, updatedAt: 0 }; saved.set(song.id, s); await done(table('songs').put(s)); }
  songs = [...saved.values()].filter((s) => !s.deleted).map((s) => s.song);
  navigator.storage?.persist?.();
  announce();
}

function write(saved: Saved) {
  done(table('songs').put(saved)).then(
    () => { if (saveError) { saveError = ''; announce(); } },
    (e) => { saveError = `Not saved: ${e?.message ?? 'this device is out of space'}`; announce(); },
  );
}

function put(song: Song) {
  songs = songs.some((s) => s.id === song.id) ? songs.map((s) => (s.id === song.id ? song : s)) : [...songs, song];
  write({ id: song.id, song, updatedAt: Date.now() });
  announce();
}

const keepVersion = (song: Song) => { lastVersion.set(song.id, Date.now()); return done(table('versions').add({ songId: song.id, savedAt: Date.now(), song } satisfies Version)); };

// Edits with the same tag in quick succession, such as typing, undo as one.
export function edit(id: string, tag: string, change: (song: Song) => Song) {
  const before = songs.find((s) => s.id === id);
  if (!before) return;
  if (Date.now() - (lastVersion.get(id) ?? 0) > VERSION_GAP) keepVersion(before);
  const sameEdit = lastEdit.id === id && lastEdit.tag === tag && Date.now() - lastEdit.at < 2000;
  if (!sameEdit) undo.set(id, [...(undo.get(id) ?? []), before].slice(-100));
  lastEdit = { id, tag, at: Date.now() };
  put(tidy(change(before)));
}

export const canUndo = (id: string) => (undo.get(id)?.length ?? 0) > 0;
export function undoEdit(id: string) {
  const before = undo.get(id)?.pop();
  lastEdit = { id: '', tag: '', at: 0 };
  if (before) put(before);
}

export const addSong = (song: Song) => put(song);

export async function removeSong(song: Song) {
  await keepVersion(song);
  songs = songs.filter((s) => s.id !== song.id);
  write({ id: song.id, song, updatedAt: Date.now(), deleted: true });
  announce();
}

export const versionsOf = async (id: string) =>
  (await done<Version[]>(table('versions', 'readonly').index('songId').getAll(id))).reverse();

export async function deletedSongs() {
  return (await done<Saved[]>(table('songs', 'readonly').getAll())).filter((s) => s.deleted).map((s) => s.song);
}

export const makeBackup = () => JSON.stringify({ app: 'backtrack', savedAt: new Date().toISOString(), songs }, null, 1);

// Puts back every song in the file. The current copy of each goes into its history.
export async function restoreBackup(text: string): Promise<number> {
  const file = JSON.parse(text);
  if (file.app !== 'backtrack' || !Array.isArray(file.songs)) throw new Error("This isn't a BackTrack backup");
  for (const song of file.songs as Song[]) {
    if (!song.id || !song.title || !song.sections || !song.progressions) throw new Error('A song in this backup is damaged');
  }
  for (const song of file.songs as Song[]) {
    const current = songs.find((s) => s.id === song.id);
    if (current) await keepVersion(current);
    put(song);
  }
  return file.songs.length;
}
