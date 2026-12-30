import { expect, test } from 'vitest';
import type { Song, TagList } from '../src/model.ts';
import { applyChanges, combine, markSent, needsSending, toChange } from '../src/sync.ts';
import type { Local, Shared, SharedLibrary } from '../src/sync.ts';

const song = (title: string): Song => ({ id: 's', title, key: '', bpm: 90, countIn: 1, kit: 'Basic', pad: 'soft', bass: 'soft', visuals: {}, progressions: [], sections: [], unused: [] });

// A device and a server, passing messages the way the app does.
class Device {
  local: Local | undefined;
  constructor(seed?: Song) { if (seed) this.local = { id: 's', song: seed, updatedAt: 0, base: { song: seed } }; }
  edit(title: string) { this.local = { ...this.local, id: 's', song: song(title), updatedAt: 1 }; }
  remove() { this.local = { ...this.local!, deleted: true }; }
  sync(server: { library: SharedLibrary }) {
    for (let round = 0; round < 3; round++) {
      const changes = this.local && needsSending(this.local) ? [toChange(this.local)] : [];
      if (round && !changes.length) break;
      server.library = applyChanges(server.library, changes).library;
      if (server.library.s) this.local = combine(this.local, server.library.s);
    }
  }
}
const start = (seed?: Song) => ({ server: { library: {} as SharedLibrary }, phone: new Device(seed), mac: new Device(seed) });

test('an edit reaches the other device', () => {
  const { server, phone, mac } = start();
  phone.edit('one'); phone.sync(server); mac.sync(server);
  expect(mac.local!.song.title).toBe('one');
  mac.edit('two'); mac.sync(server); phone.sync(server);
  expect(phone.local!.song.title).toBe('two');
  expect(needsSending(phone.local!)).toBe(false);
});

test('edits on both devices are both kept until one is picked', () => {
  const { server, phone, mac } = start();
  phone.edit('one'); phone.sync(server); mac.sync(server);
  phone.edit('phone'); mac.edit('mac');
  phone.sync(server); mac.sync(server);
  expect(mac.local!.song.title).toBe('mac');
  expect(mac.local!.other!.song.title).toBe('phone');
  mac.sync(server); // still waiting, and nothing was overwritten
  expect(server.library.s.song.title).toBe('phone');
});

test('the same edit on both devices is not a clash', () => {
  const { server, phone, mac } = start();
  phone.edit('same'); mac.edit('same');
  phone.sync(server); mac.sync(server);
  expect(mac.local!.other).toBeUndefined();
});

test('a song that came with the app: an edit on one device wins over the untouched copy', () => {
  const { server, phone, mac } = start(song('seed'));
  phone.sync(server);
  mac.edit('mac'); mac.sync(server); phone.sync(server);
  expect(mac.local!.other).toBeUndefined();
  expect(phone.local!.song.title).toBe('mac');
});

test('a deleted song disappears everywhere, but not if it was edited elsewhere', () => {
  const { server, phone, mac } = start();
  phone.edit('one'); phone.sync(server); mac.sync(server);
  phone.remove(); phone.sync(server); mac.edit('keep me'); mac.sync(server);
  expect(mac.local!.song.title).toBe('keep me');
  expect(mac.local!.other!.deleted).toBe(true);
});

test('typing during a sync is not lost', () => {
  const { server, phone } = start();
  phone.edit('one');
  phone.local = markSent(phone.local!);
  const sent = toChange(phone.local);
  phone.edit('one and more');
  server.library = applyChanges(server.library, [sent]).library;
  phone.local = combine(phone.local, server.library.s);
  expect(phone.local.song.title).toBe('one and more');
  phone.sync(server);
  expect(server.library.s.song.title).toBe('one and more');
});

test('an undo during a sync is not lost', () => {
  const { server, phone } = start(song('original'));
  phone.edit('mistake');
  phone.local = markSent(phone.local!);
  const sent = toChange(phone.local);
  phone.edit('original');
  server.library = applyChanges(server.library, [sent]).library;
  phone.sync(server);
  expect(phone.local!.song.title).toBe('original');
  expect(server.library.s.song.title).toBe('original');
});

test('tags changed on two devices join up instead of asking', () => {
  const list = (tags: Record<string, string[]>): TagList => ({ id: 'media-tags', title: 'Media tags', items: [], tags });
  const base = list({ 'a.gif': ['sad'], 'b.gif': ['old'], 'c.gif': ['keep'] });
  const mine: Local = { id: 'media-tags', song: list({ 'a.gif': ['sad', 'alice'], 'c.gif': ['keep'] }), updatedAt: 2, rev: 1, base: { song: base } };
  const theirs: Shared = { id: 'media-tags', song: list({ ...base.tags, 'd.gif': ['driving'] }), updatedAt: 3, rev: 2 };
  const after = combine(mine, theirs);
  expect(after.other).toBeUndefined();
  expect((after.song as TagList).tags).toEqual({ 'a.gif': ['sad', 'alice'], 'c.gif': ['keep'], 'd.gif': ['driving'] });
  expect(needsSending(after)).toBe(true);
  const first = combine({ id: 'media-tags', song: list({ 'a.gif': ['x'] }), updatedAt: 1 }, theirs); // both made the first tags
  expect((first.song as TagList).tags).toMatchObject({ 'a.gif': ['x'], 'd.gif': ['driving'] });
});
