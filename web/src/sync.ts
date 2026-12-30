// The rules for sharing songs between devices. The server and the app both use
// this file. No edit is ever silently overwritten.
import type { Doc, TagList } from './model.ts';

// `song` holds a song or a set. It got its name first, and devices already have
// songs saved under it.

// What the server keeps for each one. rev goes up by one with every change.
export interface Shared { id: string; song: Doc; rev: number; updatedAt: number; deleted?: boolean }
export type SharedLibrary = Record<string, Shared>;

// A device's edit, made on top of revision baseRev (0 if it never saw one).
export interface Change { id: string; song: Doc; baseRev: number; updatedAt: number; deleted?: boolean }

// What a device keeps for each song.
export interface Local {
  id: string;
  song: Doc;
  updatedAt: number;
  deleted?: boolean;
  rev?: number; // the server revision this is based on
  base?: { song: Doc; deleted?: boolean }; // what the song was at that point
  sent?: { song: Doc; deleted?: boolean }; // last sent, in case more was typed before the answer came
  other?: Shared; // edited elsewhere too: waiting for a choice
}

const text = (s: { song: Doc; deleted?: boolean }) => JSON.stringify([sorted(s.song), Boolean(s.deleted)]);
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)]));
  return value;
}
export const same = (a: { song: Doc; deleted?: boolean }, b: { song: Doc; deleted?: boolean }) => text(a) === text(b);

// Server: take every change made on top of the latest revision, and skip the rest.
// The device sees from the result that its change didn't go in.
export function applyChanges(library: SharedLibrary, changes: Change[]): { library: SharedLibrary; changed: boolean } {
  const next = { ...library };
  let changed = false;
  for (const { id, song, baseRev, updatedAt, deleted } of changes) {
    const current = next[id];
    if ((current?.rev ?? 0) !== baseRev || (current && same(current, { song, deleted }))) continue;
    next[id] = { id, song, rev: baseRev + 1, updatedAt, ...(deleted && { deleted }) };
    changed = true;
  }
  return { library: next, changed };
}

// A song changes here if it's new to the server or differs from what was last shared.
export const needsSending = (local: Local) => !local.other && (local.rev === undefined || !local.base || !same(local, local.base));

export const markSent = (local: Local): Local => ({ ...local, sent: { song: local.song, ...(local.deleted && { deleted: true }) } });
export const toChange = ({ id, song, rev, updatedAt, deleted }: Local): Change => ({ id, song, baseRev: rev ?? 0, updatedAt, ...(deleted && { deleted }) });

// Device: combine one song from the server with the copy here.
export function combine(local: Local | undefined, shared: Shared): Local {
  const { id, song, deleted, rev, updatedAt } = shared;
  const take: Local = { id, song, updatedAt, rev, base: { song, ...(deleted && { deleted }) }, ...(deleted && { deleted }) };
  if (!local) return take;
  const { other: _, sent, ...mine } = local;
  if (same(local, shared)) return take;
  // The server only has what this device sent earlier. Whatever is here now is
  // newer, even if it was an undo back to the version before.
  if (sent && same(sent, shared)) return { ...mine, rev, base: take.base };
  const editedHere = !local.base || !same(local, local.base);
  if (!editedHere) return take;
  // The server only has something this edit was made on top of: the edit stands.
  if (local.rev === rev || (local.base && same(local.base, shared))) return { ...mine, rev, base: take.base };
  if ('tags' in song && 'tags' in local.song) return { ...mine, song: joinTags(local.base?.song, local.song, song), rev, base: take.base };
  return { ...local, other: shared };
}

// Tags changed on two devices join up file by file, so there's nothing to choose.
function joinTags(base: Doc | undefined, mine: TagList, theirs: TagList): TagList {
  const before = base && 'tags' in base ? base.tags : {};
  const tags = { ...theirs.tags };
  for (const name of new Set([...Object.keys(before), ...Object.keys(mine.tags)])) {
    if (JSON.stringify(mine.tags[name]) === JSON.stringify(before[name])) continue;
    if (mine.tags[name]) tags[name] = mine.tags[name]; else delete tags[name];
  }
  return { ...theirs, tags };
}
