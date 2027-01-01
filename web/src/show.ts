// Plays a set, or one song as a set of one. This window is in charge of the sound,
// the clock, and the place in the set. The TV window only draws what it is told here.
import { Player, compile, compileCountdown, loadBand, momentAt } from './engine.ts';
import type { Track } from './engine.ts';
import { getMedia, isVideo, plainName } from './media.ts';
import type { Countdown, Library, SetItem, SetList, Song, Video } from './model.ts';
import type { Command } from './remote.ts';
import { Clips, clipAt } from './stage.ts';
import type { StageItem } from './stage.ts';
import { windowShape } from './tvWindow.ts';

export const CHANNEL = 'backtrack-show';
export const VERSION = import.meta.url; // the built file's name, which changes whenever the code does
export type FromShow = { type: 'item'; item: StageItem | null } | { type: 'state'; playing: boolean; position: number; at: number; card: boolean };
export type FromTv = { type: 'hello' } | { type: 'bye' } | { type: 'alive'; shape: number; full: boolean; version: string } | { type: 'key'; key: string };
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

// Playing one song uses the same machinery as playing a whole set.
export const setOfOne = (song: Song): SetList => ({ id: song.id, title: song.title, items: [{ id: song.id, kind: 'song', ref: song.id }] });

const tester = new Player();

export interface ShowOptions { index?: number; part?: number; clips?: boolean } // clips: play the videos inside songs

export class Show {
  index = 0;
  playing = false;
  error = '';
  tvSeen = 0;
  tvFull = false;
  tvDiffers = false; // the TV window is running another version of the app
  card = false; // the TV shows the test card. The music carries on
  onChange = () => {};
  readonly player: Player;
  readonly items: ShowItem[];
  private library: Library;
  private withClips: boolean;
  part = 0; // the section to start from
  queued: number | null = null; // the section coming at the next bar
  readonly screen = document.createElement('div'); // the videos with sound, shown in the small copy
  private video = document.createElement('video');
  private clips = new Clips(this.screen, false);
  private channel = new BroadcastChannel(CHANNEL);
  private timer = 0;
  private turn = 0; // goes up whenever something starts or stops
  private closed = false;

  constructor(items: ShowItem[], library: Library, player: Player, { index = 0, part = 0, clips = true }: ShowOptions = {}) {
    Object.assign(this, { index, part });
    this.items = items;
    this.library = library;
    this.player = player;
    this.withClips = clips;
    this.player.onEnd = () => this.ended();
    this.player.onInterrupt = () => this.changed();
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
      if (data.type === 'alive' && (data.version !== VERSION) !== this.tvDiffers) { this.tvDiffers = !this.tvDiffers; this.changed(); }
      if (data.type === 'alive' && Math.abs(data.shape - windowShape()) > 0.01) { localStorage.setItem('tvShape', String(data.shape)); this.changed(); }
      if (data.type === 'key') this.press(data.key);
      if (!wasOpen) this.changed();
    };
    this.timer = window.setInterval(() => this.tick(), 100);
    this.prepare();
  }

  get item(): ShowItem | undefined { return this.items[this.index]; }
  get tvOpen() { return Date.now() - this.tvSeen < 3000; }
  get position() { return this.item?.kind === 'video' ? this.video.currentTime : this.player.position; }

  // Parts of the screen can still call in while the page is being taken down, and
  // sending on a closed channel is an error that would blank the whole app.
  private send(message: FromShow) { if (!this.closed) this.channel.postMessage(message); }
  private sendItem() { this.send({ type: 'item', item: this.item?.stage ?? null }); this.sendState(); }
  private sendState() { this.send({ type: 'state', playing: this.live, position: this.position, at: Date.now(), card: this.card }); }
  // The phone or computer paused the sound, for a call or another app.
  get interrupted() { return this.playing && this.player.paused; }
  // False while sounds are still loading.
  get live() { return this.playing && !this.interrupted && (this.item?.kind === 'video' ? !this.video.paused : this.player.running); }

  get videoShowing() { return [...this.screen.querySelectorAll('video')].some((v) => !v.hidden); }

  private tick() {
    this.sendState();
    const { item } = this;
    if (this.queued !== null && !this.player.jumping) { this.queued = null; this.onChange(); }
    this.clips.sync(this.live && item?.kind === 'song' ? clipAt(item.track!, this.player.position) : null);
  }

  showCard(card: boolean) { this.card = card; this.changed(); }

  private changed() { this.sendState(); this.onChange(); }

  // Gets the current item's sounds and videos ready.
  private async prepare() {
    const { item, turn } = this;
    if (item?.song) loadBand(item.song, this.library.sounds).catch(() => {});
    this.clips.load(this.withClips && item?.kind === 'song' ? item.track!.sections.flatMap((s) => s.look.clip ?? []) : []);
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
    const ready = () => { if (turn === this.turn) this.changed(); };
    const failed = (e: Error) => { if (turn === this.turn) { this.halt(); this.error = e.message; this.changed(); } };
    if (item.kind === 'video') {
      this.video.currentTime = 0;
      this.video.hidden = false;
      this.video.play().then(ready, failed);
    } else {
      this.player.play(item.track!, loadBand(item.song ?? item.countdown?.music ?? this.library.songs[0], this.library.sounds), item.kind === 'song' ? this.part : 0).then(ready, failed);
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
    if (key === ' ') { if (this.interrupted) this.player.resume()?.then(() => this.changed()); else if (this.playing) this.stop(); else this.begin(); }
    if (key === 'ArrowRight') this.go(this.index + 1);
    if (key === 'ArrowLeft') this.go(this.index - 1);
    if (key === 'ArrowUp') this.movePart(1);
    if (key === 'ArrowDown') this.movePart(-1);
  }

  // From a phone. It may be a moment behind, so nothing here depends on what it was showing.
  obey(command: Command) {
    if (command.do === 'start') { if (this.interrupted || !this.playing) this.press(' '); }
    if (command.do === 'stop' && this.playing) this.stop();
    if (command.do === 'go' && command.index !== this.index) this.go(command.index);
    if (command.do === 'part' && command.index === this.index) this.toPart(command.part);
    if (command.do === 'step' && command.index === this.index) this.movePart(command.by);
  }

  // Starting again picks up from the part it stopped in.
  private stop() {
    this.part = this.partNow;
    this.halt();
    this.changed();
  }

  get partNow() {
    const { item, player } = this;
    if (!this.playing || !item?.track?.sections.length || !player.running) return this.part;
    return this.queued ?? momentAt(item.track, player.position, this.part).sectionIndex;
  }

  // As in the Mac app: up is the next part and down the one before, round and
  // round. A playing song changes at the next bar, and more presses go further.
  private movePart(by: number) {
    const count = this.item?.track?.sections.length ?? 1;
    this.toPart((this.partNow + by + count) % count);
  }

  toPart(to: number) {
    const { item, player } = this;
    if (item?.kind !== 'song' || !item.track?.sections[to]) return;
    const { sections } = item.track;
    if (this.playing && player.running) {
      player.jump(sections[to].start, player.nextBar);
      this.queued = to;
    } else if (!this.playing) this.part = to;
    this.changed();
  }

  // Kick and snare for two bars, to check where the sound comes out.
  testSound() {
    const track: Track = { title: 'Test', beat: 0.5, countInBeats: 0, sections: [], duration: 4, events: Array.from({ length: 8 }, (_, i) => ({ time: i * 0.5, voice: i % 2 ? 'snare' as const : 'kick' as const, velocity: 1 })) };
    return tester.play(track, loadBand(this.library.songs[0], this.library.sounds));
  }

  close() {
    this.halt();
    this.player.onEnd = this.player.onInterrupt = () => {};
    clearInterval(this.timer);
    this.send({ type: 'item', item: null });
    this.clips.clear();
    if (this.video.src) URL.revokeObjectURL(this.video.src);
    this.closed = true;
    this.channel.close();
  }
}
