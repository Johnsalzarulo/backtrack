// Songs live in this device's database. Every change is saved as it happens,
// then shared with the other devices when there's a connection and a login.
import { useSyncExternalStore } from 'react';
import { TAGS, isSet, isSong, isTags, tidy } from './model.ts';
import type { Doc, Library, SetList, Song } from './model.ts';
import { combine, markSent, needsSending, toChange } from './sync.ts';
import type { Local, Shared } from './sync.ts';

export interface Version { n?: number; songId: string; savedAt: number; song: Doc }

const VERSION_GAP = 10 * 60 * 1000; // one history entry per ten minutes of editing

let db: IDBDatabase;
const done = <T>(request: IDBRequest<T>) => new Promise<T>((ok, fail) => { request.onsuccess = () => ok(request.result); request.onerror = () => fail(request.error); });
const table = (name: 'songs' | 'versions', mode: IDBTransactionMode = 'readwrite') => db.transaction(name, mode).objectStore(name);

let library: Library;
const records = new Map<string, Local>();
let saveError = '';
export type SyncState = 'off' | 'login' | 'waiting' | 'syncing' | 'done' | 'offline' | 'failed';
let syncState: SyncState = 'waiting';
const listeners = new Set<() => void>();
const undo = new Map<string, Doc[]>();
const lastVersion = new Map<string, number>();
let lastEdit = { id: '', tag: '', at: 0 };

const makeSnapshot = () => {
  const live = [...records.values()].filter((r) => !r.deleted || r.other);
  return {
    songs: live.map((r) => r.song).filter(isSong).sort((a, b) => a.title.localeCompare(b.title)),
    sets: live.map((r) => r.song).filter(isSet).sort((a, b) => a.title.localeCompare(b.title)),
    tags: live.map((r) => r.song).find(isTags)?.tags ?? {},
    clashes: live.filter((r) => r.other),
    saveError, syncState,
  };
};
let snapshot = makeSnapshot();
function announce() {
  snapshot = makeSnapshot();
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStore = () => useSyncExternalStore(subscribe, () => snapshot);
export const getLibrary = () => library;

// The TV window only listens. Syncing is up to the window that runs the show.
export async function open(syncing: boolean) {
  const request = indexedDB.open('backtrack', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('songs', { keyPath: 'id' });
    request.result.createObjectStore('versions', { keyPath: 'n', autoIncrement: true }).createIndex('songId', 'songId');
  };
  db = await done(request);
  const response = await fetch('/library.json');
  if (!response.ok) throw new Error(`library.json: ${response.status}`);
  library = await response.json();
  for (const saved of await done<Local[]>(table('songs', 'readonly').getAll())) records.set(saved.id, saved);
  // Songs and sets that came with the app are added once, and stay deleted if deleted.
  // Their base is the original, so an untouched copy never counts as an edit.
  for (const song of [...library.songs, ...library.sets]) {
    const saved = records.get(song.id);
    if (saved?.base) continue;
    const record: Local = saved ? { ...saved, base: { song } } : { id: song.id, song, updatedAt: 0, base: { song } };
    records.set(song.id, record);
    await done(table('songs').put(record));
  }
  navigator.storage?.persist?.();
  tabs.onmessage = ({ data }) => { changedElsewhere(data).catch(() => {}); };
  announce();
  if (!syncing) return;
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  sync();
}

// Every open tab has its own copy of the songs, so they tell each other about changes.
const tabs = new BroadcastChannel('backtrack-songs');
async function changedElsewhere(id: string) {
  const record = await done<Local | undefined>(table('songs', 'readonly').get(id));
  if (!record || JSON.stringify(record) === JSON.stringify(records.get(id))) return;
  if (JSON.stringify(record.song) !== JSON.stringify(records.get(id)?.song)) undo.delete(id);
  records.set(id, record);
  announce();
}

function write(record: Local) {
  records.set(record.id, record);
  done(table('songs').put(record)).then(
    () => { tabs.postMessage(record.id); if (saveError) { saveError = ''; announce(); } },
    (e) => { saveError = `Not saved: ${e?.message ?? 'this device is out of space'}`; announce(); },
  );
}

function put(song: Doc) {
  const { deleted: _, ...record } = records.get(song.id) ?? { id: song.id };
  write({ ...record, song, updatedAt: Date.now() });
  announce();
  syncSoon();
}

let timer = 0;
function syncSoon() {
  if (syncState === 'done' || syncState === 'offline' || syncState === 'failed') setSync('waiting');
  clearTimeout(timer);
  timer = window.setTimeout(sync, 3000);
}
function setSync(state: SyncState) { if (state !== syncState) { syncState = state; announce(); } }

let syncing = false;
export async function sync() {
  if (syncing) { syncSoon(); return; }
  clearTimeout(timer);
  if (!navigator.onLine) { setSync('offline'); return; }
  syncing = true;
  try {
    // Usually one round. A second sends edits that turn out not to clash.
    for (let round = 0; round < 3; round++) {
      const edited = [...records.values()].filter(needsSending);
      const changes = edited.map(toChange);
      if (round && !changes.length) break;
      if (syncState !== 'login' && syncState !== 'off') setSync('syncing');
      for (const record of edited) if (JSON.stringify(record.sent?.song) !== JSON.stringify(record.song)) write(markSent(record));
      const response = await fetch('/api/library', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ changes }), signal: AbortSignal.timeout(20000) });
      if (response.status === 401) { setSync('login'); return; }
      if (response.status === 503 || response.status === 404 || response.status === 405) { setSync('off'); return; }
      if (!response.ok) throw new Error(String(response.status));
      const { songs } = (await response.json()) as { songs: Shared[] };
      for (const shared of songs) {
        const before = records.get(shared.id);
        const after = combine(before, shared);
        if (JSON.stringify(after) === JSON.stringify(before)) continue;
        write(after); // before any waiting, so an edit made meanwhile isn't overwritten
        // Keep the copy being replaced, and don't let undo bring it back by surprise.
        if (before && after.song !== before.song && JSON.stringify(after.song) !== JSON.stringify(before.song)) { undo.delete(shared.id); await keepVersion(before.song); }
      }
    }
    syncState = [...records.values()].some(needsSending) ? 'waiting' : 'done';
    announce();
  } catch {
    setSync(navigator.onLine ? 'failed' : 'offline');
    clearTimeout(timer);
    timer = window.setTimeout(sync, 30_000);
  } finally {
    syncing = false;
  }
}

// Settles a song that was changed on two devices. The other version goes into its history.
export async function settle(id: string, keep: 'mine' | 'other') {
  const record = records.get(id);
  if (!record?.other) return;
  const { other, sent: _, ...mine } = record;
  const base = { song: other.song, ...(other.deleted && { deleted: true }) };
  await keepVersion(keep === 'mine' ? other.song : mine.song);
  undo.delete(id);
  write(keep === 'mine' ? { ...mine, rev: other.rev, base } : { id, song: other.song, updatedAt: other.updatedAt, rev: other.rev, base, ...(other.deleted && { deleted: true }) });
  announce();
  sync();
}

const keepVersion = (song: Doc) => { lastVersion.set(song.id, Date.now()); return done(table('versions').add({ songId: song.id, savedAt: Date.now(), song } satisfies Version)); };

// Edits with the same tag in quick succession, such as typing, undo as one.
export function edit(id: string, tag: string, change: (song: Song) => Song) {
  editDoc(id, tag, (doc) => (isSong(doc) ? tidy(change(doc)) : doc));
}
export function editSet(id: string, tag: string, change: (set: SetList) => SetList) {
  editDoc(id, tag, (doc) => (isSet(doc) ? change(doc) : doc));
}
function editDoc(id: string, tag: string, change: (doc: Doc) => Doc) {
  const before = records.get(id)?.song;
  if (!before) return;
  if (Date.now() - (lastVersion.get(id) ?? 0) > VERSION_GAP) keepVersion(before);
  const sameEdit = lastEdit.id === id && lastEdit.tag === tag && Date.now() - lastEdit.at < 2000;
  if (!sameEdit) undo.set(id, [...(undo.get(id) ?? []), before].slice(-100));
  lastEdit = { id, tag, at: Date.now() };
  put(change(before));
}

export const canUndo = (id: string) => (undo.get(id)?.length ?? 0) > 0;
export function undoEdit(id: string) {
  const before = undo.get(id)?.pop();
  lastEdit = { id: '', tag: '', at: 0 };
  if (before) put(before);
}

export const addDoc = (song: Doc) => put(song);

export function setTags(files: string[], change: (tags: string[]) => string[]) {
  const tags = { ...snapshot.tags };
  for (const file of files) {
    const next = [...new Set(change(tags[file] ?? []))].sort();
    if (next.length) tags[file] = next; else delete tags[file];
  }
  put({ id: TAGS, title: 'Media tags', items: [], tags });
}

export async function removeDoc(song: Doc) {
  await keepVersion(song);
  write({ ...records.get(song.id)!, song, updatedAt: Date.now(), deleted: true });
  announce();
  syncSoon();
}

export const versionsOf = async (id: string) =>
  (await done<Version[]>(table('versions', 'readonly').index('songId').getAll(id))).reverse();

export const deletedDocs = () => [...records.values()].filter((r) => r.deleted && !r.other).map((r) => r.song);

export const makeBackup = () => JSON.stringify({ app: 'backtrack', savedAt: new Date().toISOString(), songs: snapshot.songs, sets: snapshot.sets, tags: snapshot.tags }, null, 1);

// Puts back every song and set in the file. The current copy of each goes into its history.
export async function restoreBackup(text: string): Promise<number> {
  const file = JSON.parse(text);
  if (file.app !== 'backtrack' || !Array.isArray(file.songs)) throw new Error("This isn't a BackTrack backup");
  for (const song of file.songs as Song[]) {
    if (!song.id || !song.title || !song.sections || !song.progressions) throw new Error('A song in this backup is damaged');
  }
  const docs: Doc[] = [...file.songs, ...(file.sets ?? []).filter((s: SetList) => s.id && s.title && Array.isArray(s.items))];
  for (const song of docs) {
    const current = records.get(song.id);
    if (current) await keepVersion(current.song);
    put(song);
  }
  for (const [name, tags] of Object.entries((file.tags ?? {}) as Record<string, string[]>)) setTags([name], (now) => [...now, ...tags]);
  return file.songs.length;
}
