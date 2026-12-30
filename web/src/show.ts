// Runs a show. This window is in charge of the sound, the clock, and the place
// in the set. The TV window only draws what it is told here.
import { Player, compile, compileCountdown, loadBand, momentAt } from './engine.ts';
import type { Track } from './engine.ts';
import { getMedia, isVideo, plainName } from './media.ts';
import type { Countdown, Library, SetItem, SetList, Song, Video } from './model.ts';
import { Clips, clipAt } from './stage.ts';
import type { StageItem } from './stage.ts';
import { tvShape } from './tvWindow.ts';

export const CHANNEL = 'backtrack-show';
export type FromShow = { type: 'item'; item: StageItem | null } | { type: 'state'; playing: boolean; position: number; at: number };
export type FromTv = { type: 'hello' } | { type: 'bye' } | { type: 'alive'; shape: number; full: boolean } | { type: 'key'; key: string };
export const KEYS = [' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export interface ShowItem {
  id: string; title: string; kind: SetItem['kind']; then?: 'continue';
  song?: Song; video?: Video; countdown?: Countdown; track?: Track; stage: StageItem | null; // null: nothing to play
}

// The video a set item plays: one that came with the app, or any added file.
export function videoOf({ ref, video }: SetItem, videos: Video[]): Video | undefined {
  const found = videos.find((v) => v.title === ref) ?? (isVideo(ref) ? { title: plainName(ref), file: ref, volume: 100 } : undefined);
  return found && { ...found, ...video };
}

// Everything is worked out when the show opens, so later edits can't change it.
export function lineUp(set: SetList, songs: Song[], { videos, countdowns, patterns }: Library): ShowItem[] {
  return set.items.map((entry): ShowItem => {
    const { id, kind, ref, then } = entry;
    const item = { id, kind, then, title: ref, stage: null };
    if (kind === 'song') {
      const song = songs.find((s) => s.id === ref);
      if (!song?.sections.length) return { ...item, title: song?.title ?? 'Deleted song' };
      const track = compile(song, patterns);
      return { ...item, title: song.title, song, track, stage: { kind, track } };
    }
    if (kind === 'countdown') {
      const countdown = countdowns.find((c) => c.title === ref);
      return countdown ? { ...item, countdown, track: compileCountdown(countdown, patterns), stage: { kind, countdown } } : item;
    }
    const video = videoOf(entry, videos);
    return video ? { ...item, title: video.title, video, stage: { kind, file: video.file, loop: video.loop } } : item;
  });
}

export class Show {
  index = 0;
  playing = false;
  error = '';
  tvSeen = 0;
  tvFull = false;
  onChange = () => {};
  readonly player = new Player();
  readonly items: ShowItem[];
  private library: Library;
  part = 0; // the section Space starts from
  queued: number | null = null; // the section coming at the next bar
  readonly screen = document.createElement('div'); // the videos with sound, shown in the small copy
  private video = document.createElement('video');
  private clips = new Clips(this.screen, false);
  private channel = new BroadcastChannel(CHANNEL);
  private timer = 0;
  private turn = 0; // goes up whenever something starts or stops

  constructor(items: ShowItem[], library: Library) {
    this.items = items;
    this.library = library;
    this.player.onEnd = () => this.ended();
    this.player.onInterrupt = () => { this.halt(); this.error = 'Something paused the sound. Press Space to start this one again.'; this.changed(); };
    this.video.onended = () => this.ended();
    this.video.playsInline = true;
    this.video.hidden = true;
    this.screen.append(this.video);
    this.channel.onmessage = ({ data }: MessageEvent<FromTv>) => {
      if (data.type === 'bye') { this.tvSeen = 0; this.changed(); return; }
      const wasOpen = this.tvOpen;
      this.tvSeen = Date.now();
      if (data.type === 'hello') this.sendItem();
      if (data.type === 'alive' && data.full !== this.tvFull) { this.tvFull = data.full; this.changed(); }
      if (data.type === 'alive' && Math.abs(data.shape - tvShape()) > 0.01) { localStorage.setItem('tvShape', String(data.shape)); this.changed(); }
      if (data.type === 'key') this.press(data.key);
      if (!wasOpen) this.changed();
    };
    this.timer = window.setInterval(() => this.tick(), 100);
    this.prepare();
  }

  get item(): ShowItem | undefined { return this.items[this.index]; }
  get tvOpen() { return Date.now() - this.tvSeen < 3000; }
  get position() { return this.item?.kind === 'video' ? this.video.currentTime : this.player.position; }

  private send(message: FromShow) { this.channel.postMessage(message); }
  private sendItem() { this.send({ type: 'item', item: this.item?.stage ?? null }); this.sendState(); }
  private sendState() { this.send({ type: 'state', playing: this.live, position: this.position, at: Date.now() }); }
  // False while sounds are still loading.
  get live() { return this.playing && (this.item?.kind === 'video' ? !this.video.paused : this.player.running); }

  get videoShowing() { return [...this.screen.querySelectorAll('video')].some((v) => !v.hidden); }

  private tick() {
    this.sendState();
    const { item } = this;
    if (this.queued !== null && !this.player.jumping) { this.queued = null; this.onChange(); }
    this.clips.sync(this.live && item?.kind === 'song' ? clipAt(item.track!, this.player.position) : null);
  }

  private changed() { this.sendState(); this.onChange(); }

  // Gets the current item's sounds and videos ready.
  private async prepare() {
    const { item, turn } = this;
    if (item?.song) loadBand(item.song, this.library.sounds).catch(() => {});
    this.clips.load(item?.kind === 'song' ? item.track!.sections.flatMap((s) => s.look.clip ?? []) : []);
    if (this.video.src) { URL.revokeObjectURL(this.video.src); this.video.removeAttribute('src'); this.video.load(); }
    this.sendItem();
    if (item?.kind !== 'video' || !item.video) return true;
    const blob = await getMedia(item.video.file);
    if (turn !== this.turn || !blob) return Boolean(blob);
    this.video.src = URL.createObjectURL(blob);
    this.video.loop = Boolean(item.video.loop);
    this.video.volume = item.video.volume / 100;
    return true;
  }

  halt() {
    this.turn++;
    this.playing = false;
    this.player.stop();
    this.queued = null;
    this.video.pause();
    this.video.hidden = true;
    this.clips.sync(null);
  }

  begin() {
    const { item } = this;
    if (!item?.stage) return;
    if (item.kind === 'video' && !this.video.src) { this.go(this.index); return; } // still opening, or missing
    const turn = ++this.turn;
    this.error = '';
    this.playing = true;
    const failed = (e: Error) => { if (turn === this.turn) { this.halt(); this.error = e.message; this.changed(); } };
    if (item.kind === 'video') {
      this.video.currentTime = 0;
      this.video.hidden = false;
      this.video.play().then(() => this.changed(), failed);
    } else {
      this.player.play(item.track!, loadBand(item.song ?? item.countdown?.music ?? this.library.songs[0], this.library.sounds), item.kind === 'song' ? this.part : 0).then(() => this.changed(), failed);
    }
    this.changed();
  }

  // Picks up files that arrived after this item came up.
  reload() { if (!this.playing) this.prepare(); }

  // Songs and countdowns wait for Space. Videos start as soon as they come up.
  async go(to: number, start = false) {
    if (!this.items[to]) return;
    this.halt();
    this.index = to;
    this.part = 0;
    this.error = '';
    const { turn } = this;
    this.changed();
    const ready = await this.prepare();
    if (turn !== this.turn) return;
    const { kind, title, stage, video } = this.item!;
    if (!stage || !ready) { this.error = video && stage ? `${video.file} isn't on this device` : `Can't play ${title}`; this.changed(); return; }
    if (start || kind === 'video') this.begin(); else this.changed();
  }

  // Moves on by itself, past anything that can't be played.
  private async ended() {
    const start = this.item?.then === 'continue';
    this.halt();
    const { turn } = this;
    let to = this.index + 1;
    while (this.items[to] && !(await this.canPlay(this.items[to]))) to++;
    if (turn !== this.turn) return; // a key was pressed meanwhile
    if (this.items[to]) this.go(to, start); else this.changed();
  }
  private async canPlay({ stage, video }: ShowItem) { return Boolean(stage && (!video || (await getMedia(video.file)))); }

  press(key: string) {
    if (key === ' ') { if (this.playing) { this.halt(); this.changed(); } else this.begin(); }
    if (key === 'ArrowRight') this.go(this.index + 1);
    if (key === 'ArrowLeft') this.go(this.index - 1);
    if (key === 'ArrowUp') this.movePart(1);
    if (key === 'ArrowDown') this.movePart(-1);
  }

  // As in the Mac app: up is the next part and down the one before, round and
  // round. A playing song changes at the next bar, and more presses go further.
  private movePart(by: number) {
    const { item, player } = this;
    if (item?.kind !== 'song' || !item.track) return;
    const { sections } = item.track;
    const from = this.playing ? this.queued ?? (player.running ? momentAt(item.track, player.position, this.part).sectionIndex : this.part) : this.part;
    const to = (from + by + sections.length) % sections.length;
    if (this.playing && player.running) {
      player.jump(sections[to].start, player.nextBar);
      this.queued = to;
    } else if (!this.playing) this.part = to;
    this.changed();
  }

  // Kick and snare for two bars, to check where the sound comes out.
  testSound() {
    const track: Track = { title: 'Test', beat: 0.5, countInBeats: 0, sections: [], duration: 4, events: Array.from({ length: 8 }, (_, i) => ({ time: i * 0.5, voice: i % 2 ? 'snare' as const : 'kick' as const, velocity: 1 })) };
    const tester = new Player();
    return tester.play(track, loadBand(this.library.songs[0], this.library.sounds));
  }

  close() {
    this.halt();
    clearInterval(this.timer);
    this.send({ type: 'item', item: null });
    this.clips.clear();
    if (this.video.src) URL.revokeObjectURL(this.video.src);
    this.channel.close();
  }
}
