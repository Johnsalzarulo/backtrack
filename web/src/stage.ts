// Everything the audience sees, in one element: drawings, images, and videos.
// The TV window, the performer's small copy, and the previews all use it.
import { momentAt } from './engine.ts';
import type { Track } from './engine.ts';
import type { Countdown } from './model.ts';
import { Picture, getMedia, keyOf } from './media.ts';
import type { TvPicture } from './tvWindow.ts';
import { Artist } from './visuals.ts';

export type StageItem = { kind: 'song'; track: Track } | { kind: 'countdown'; countdown: Countdown } | { kind: 'video'; file: string; loop?: boolean };

export interface ClipCue { file: string; at: number; volume: number }
// The clip a song should be showing now, if it has one.
export function clipAt(track: Track, position: number): ClipCue | null {
  const { countIn, section } = momentAt(track, position);
  return countIn === null && section.look.clip ? { file: section.look.clip, at: position - section.start, volume: section.look.clipVolume } : null;
}

// How to keep a video in step. Skipping freezes the picture for a moment, so
// small gaps are closed by playing slightly faster or slower instead.
export function steer(gap: number, muted: boolean, sinceSkip: number): 'skip' | number {
  if ((gap > 0.4 || gap < -1.5) && sinceSkip > 2) return 'skip'; // a little ahead, it can just wait
  if (muted) return Math.abs(gap) < 0.02 ? 1 : 1 + Math.max(-0.5, Math.min(0.25, Math.round(gap * 50) / 50));
  return Math.abs(gap) < 0.1 ? 1 : 1 + Math.sign(gap) * 0.03; // too little to hear
}

// Plays videos in step with a clock.
export class Clips {
  private skipped = -Infinity; // when the last skip began
  private skipTime = 0.2; // how long skips take here
  private all = new Map<string, HTMLVideoElement>();
  private ready = 0;
  private parent: HTMLElement | null;
  private muted: boolean;
  constructor(parent: HTMLElement | null, muted: boolean) { this.parent = parent; this.muted = muted; }

  async load(names: string[]) {
    this.clear();
    const round = this.ready;
    await Promise.all([...new Set(names)].map(async (name) => {
      const blob = await getMedia(name);
      if (!blob || round !== this.ready) return;
      const video = document.createElement('video');
      video.muted = this.muted; video.playsInline = true; video.preload = 'auto'; video.hidden = true;
      video.src = URL.createObjectURL(blob);
      this.parent?.append(video);
      this.all.set(keyOf(name), video);
    }));
  }

  get(name: string) { return this.all.get(keyOf(name)); }

  // Shows and plays one video at this point, and stops the rest. Returns false
  // when there's nothing to show, or the video is over.
  sync(cue: ClipCue | null, loop = false): boolean {
    const wanted = cue && this.get(cue.file);
    const shown = Boolean(wanted && !wanted.error && wanted.readyState >= 1 && (loop || cue!.at < wanted.duration - 0.05));
    for (const video of this.all.values()) {
      if (shown && video === wanted) continue;
      video.hidden = true;
      if (!video.paused) video.pause();
    }
    if (!shown || !wanted) return false;
    const at = loop ? cue!.at % wanted.duration : cue!.at;
    wanted.loop = loop;
    wanted.hidden = false;
    wanted.volume = cue!.volume;
    if (!wanted.seeking) {
      const { duration } = wanted;
      let gap = at - wanted.currentTime;
      if (loop && Math.abs(gap) > duration / 2) gap -= Math.sign(gap) * duration; // the shorter way round
      const now = performance.now() / 1000;
      const how = steer(gap, this.muted, now - this.skipped);
      if (how === 'skip') {
        this.skipped = now;
        wanted.onseeked = () => { this.skipTime = Math.min(1.4, performance.now() / 1000 - now); };
        // Aim ahead, because the clock keeps going while the video skips.
        wanted.currentTime = at < 0.3 ? at : Math.min(duration - 0.05, at + this.skipTime);
        wanted.playbackRate = 1;
      } else if (wanted.playbackRate !== how) wanted.playbackRate = how;
    }
    if (wanted.paused) wanted.play().catch(() => {});
    return true;
  }

  clear() {
    this.ready++;
    for (const video of this.all.values()) { video.pause(); URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.remove(); }
    this.all.clear();
  }
}

export class Stage {
  private item: StageItem | null = null;
  private artist: Artist;
  private clips: Clips;
  private pictures = new Map<string, Picture>();
  private canvas = document.createElement('canvas');

  private elsewhere: (() => boolean) | null;
  private root: HTMLElement;

  // `elsewhere` says whether a video is already showing on top, so this doesn't play its own.
  constructor(root: HTMLElement, elsewhere: (() => boolean) | null = null) {
    this.elsewhere = elsewhere;
    this.root = root;
    root.classList.add('stage');
    root.prepend(this.canvas);
    this.artist = new Artist(this.canvas);
    this.clips = new Clips(root, true); // the performer's window plays the sound
    // Canvas text doesn't wait for its font, so ask for it.
    document.fonts.load("300 20px 'Roboto Mono'"); document.fonts.load("500 20px 'Roboto Mono'");
  }

  // Small copies have no edges cut off, so they leave those out.
  fit({ edges, whole }: Pick<TvPicture, 'edges' | 'whole'>) {
    this.artist.edges = edges / 100;
    this.artist.whole = whole;
    this.root.classList.toggle('whole', whole);
    this.root.style.setProperty('--edges', `${edges}%`);
  }

  set(item: StageItem | null) {
    this.item = item;
    for (const p of this.pictures.values()) p.close();
    this.pictures.clear();
    if (!this.elsewhere) this.clips.load(item?.kind === 'video' ? [item.file] : item?.kind === 'song' ? item.track.sections.flatMap((s) => s.look.clip ?? []) : []);
    if (item?.kind !== 'song') return;
    const { pictures } = this;
    for (const name of new Set(item.track.sections.flatMap((s) => s.look.images))) {
      const picture = new Picture();
      getMedia(name).then(async (blob) => {
        if (!blob || this.item !== item || pictures.has(name) || !blob.type.startsWith('image/')) return;
        pictures.set(name, picture);
        await picture.load(blob);
      }).catch(() => { if (pictures.get(name) === picture) pictures.delete(name); }); // falls back to the drawn style
    }
  }

  draw(playing: boolean, position: number, card = false) {
    const { item, clips } = this;
    this.root.classList.toggle('testing', card);
    if (card || !item || !playing) { clips.sync(null); this.artist.draw({ kind: card ? 'card' : 'idle' }); return; }
    if (item.kind === 'video') {
      if (this.elsewhere ? !this.elsewhere() : !clips.sync({ file: item.file, at: position, volume: 1 }, item.loop)) this.artist.draw({ kind: 'idle' });
    } else if (item.kind === 'countdown') {
      const { label, seconds, messages, messageSeconds } = item.countdown;
      this.artist.draw({ kind: 'countdown', label, total: seconds, left: Math.max(0, seconds - position), message: messages[Math.floor(position / messageSeconds) % messages.length] ?? '' });
    } else {
      const at = Math.max(0, Math.min(position, item.track.duration - 0.001));
      if (this.elsewhere ? this.elsewhere() : clips.sync(clipAt(item.track, at))) return;
      const { section, bar, beat } = momentAt(item.track, at);
      const { images, every } = section.look;
      const name = images[(every === 'beat' ? bar * 4 + beat : bar) % images.length];
      this.artist.draw({ kind: 'song', track: item.track, position: at, image: name === undefined ? null : this.pictures.get(name)?.current() });
    }
  }

  close() { this.set(null); this.clips.clear(); this.canvas.remove(); }
}
