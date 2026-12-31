// Turns a song into a timed list of notes and plays it with Web Audio. The note
// rules match the Mac app's Generators.swift, Clock.swift, and AudioEngine.swift.
import { INKS, barsOf, chosen, linesOf, parseChord, progressionOf, songWords } from './model.ts';
import { DRUMS, beatOf, lineOf, stepsOf, stepsOfLine } from './patterns.ts';
import type { Countdown, Level, Pattern, Section, Song, Sounds } from './model.ts';
import { backgroundOf } from './words.ts';

type Voice = 'kick' | 'snare' | 'hh' | 'pad' | 'bass';
export interface Note { time: number; voice: Voice; velocity: number; pitch?: number; up?: number; end?: number; attack?: number; quick?: boolean; countIn?: boolean } // up = semitones above where the pitch would land. quick = skip the sound's fade-in
export interface TrackSection { id: string; name: string; start: number; end: number; bars: number; bar: number; cells: string[]; lines: string[]; lineEnds: number[]; pad: Level; look: Look } // lineEnds: 0 to 1 through the section
export interface Look { scene: string; words: string; background: string; effect: string; ink: string; paper?: string; lit: boolean; color: boolean; images: string[]; every: 'bar' | 'beat'; clip?: string; clipVolume: number }
export interface Track { title: string; beat: number; countInBeats: number; sections: TrackSection[]; events: Note[]; duration: number }

const VELOCITY: Record<string, number> = { X: 1, x: 0.35 };

function padNotes(level: Level, root: number, minor: boolean, tick: number, changed: boolean): [number, number][] {
  const third = (root + (minor ? 3 : 4)) % 12;
  const fifth = (root + 7) % 12;
  if (level === 1 && tick === 0 && changed) return [[root, 0.55], [fifth, 0.55]];
  if (level === 2 && tick % 4 === 0) return [[root, 0.45], [third, 0.45], [fifth, 0.45]];
  if (level === 3 && tick % 2 === 0) return [[[root, third, fifth][(tick / 2) % 3], 0.5]];
  return [];
}

const BASS_EVERY = [0, 16, 8, 4];

// The notes one step of a bass or pad line plays: pitch, semitones up, and velocity.
function lineNotes(voice: 'pad' | 'bass', step: string, root: number, minor: boolean, wide?: boolean): [number, number, number][] {
  const third = minor ? 3 : 4;
  if (voice === 'bass') return step === '.' ? [] : [[root, { R: 0, 3: third, 5: 7, 8: 12 }[step] ?? 0, 1]];
  const [low, middle, high] = [root, (root + third) % 12, (root + 7) % 12];
  if (step === 'X' || step === 'x') {
    const loud = step === 'X' ? 0.45 : 0.18;
    return wide ? [[low, -12, loud], [high, 0, loud], [middle, 12, loud], [low, 12, loud * 0.6]] : [[low, 0, loud], [middle, 0, loud], [high, 0, loud]];
  }
  const one = { R: [low, 0], 3: [middle, 0], 5: [high, 0], 8: [low, 12] }[step];
  return one ? [[one[0], one[1], 0.8]] : [];
}

// The whole song, after the count-in.
// Times are in seconds from the start of the count-in.
export function compile(song: Song, patterns: Pattern[]): Track {
  const beat = 60 / song.bpm;
  const bar = beat * 4;
  const events: Note[] = [];
  const sections: TrackSection[] = [];
  const countInBeats = song.countIn * 4;
  for (let i = 0; i < countInBeats; i++) events.push({ time: i * beat, voice: 'hh', velocity: i % 4 === 0 ? 1 : 0.55, countIn: true });

  // Pads and bass ring until the chord changes, or until the Mac app's voice
  // pool (8 pads, 4 bass) would have reused their slot.
  const ringing: Record<'pad' | 'bass', Note[]> = { pad: [], bass: [] };
  const release = (time: number) => {
    for (const notes of Object.values(ringing)) {
      for (const note of notes) note.end = time;
      notes.length = 0;
    }
  };
  const ring = (voice: 'pad' | 'bass', time: number, pitch: number, velocity: number) => {
    const note: Note = { time, voice, velocity, pitch, end: Infinity };
    if (ringing[voice].length === (voice === 'pad' ? 8 : 4)) ringing[voice].shift()!.end = time;
    ringing[voice].push(note);
    events.push(note);
  };

  let time = countInBeats * beat;
  for (const section of song.sections) {
    const cells = barsOf(progressionOf(song, section));
    const bars = cells.length * section.repeats;
    const pattern = beatOf(section, patterns);
    const drums = DRUMS.map((voice) => ({ voice, grid: stepsOf(pattern[voice]).map((c) => VELOCITY[c] ?? 0) }));
    const lines = linesOf(section.lyrics);
    sections.push({ id: section.id, name: section.name, start: time, end: time + bars * bar, bars, bar, cells, lines, lineEnds: lineEnds(section, lines.length), pad: section.pad, look: lookOf(song, section) });
    release(time);
    const written = { pad: lineOf(section, 'pad'), bass: lineOf(section, 'bass') };
    const steps = { pad: stepsOfLine(written.pad, pattern.kick), bass: stepsOfLine(written.bass, pattern.kick) };
    // Each note of a line takes over from the one before, so they never pile up.
    const hit = (voice: 'pad' | 'bass', tick: number, at: number, b: number) => {
      const { steps: word, short, wide } = written[voice];
      const symbol = cells[b % cells.length];
      if (word === 'hold' && b && symbol === cells[(b - 1) % cells.length]) return;
      const { root, minor } = parseChord(symbol);
      const notes = lineNotes(voice, steps[voice][tick], root, minor, wide);
      if (!notes.length) return;
      for (const note of ringing[voice]) note.end = at;
      ringing[voice].length = 0;
      const attack = voice === 'bass' ? 0.012 : short ? 0.015 : 0.06;
      const end = short ? Math.min(at + (voice === 'pad' ? 0.45 : 0.22) * beat, time + (b + 1) * bar) : Infinity;
      for (const [pitch, up, velocity] of notes) {
        const note: Note = { time: at, voice, velocity, pitch, up, end, attack, quick: voice === 'pad' && word !== 'hold' };
        events.push(note);
        if (!short) ringing[voice].push(note);
      }
    };
    for (let b = 0; b < bars; b++) {
      const symbol = cells[b % cells.length];
      const { root, minor } = parseChord(symbol);
      const changed = b === 0 || symbol !== cells[(b - 1) % cells.length];
      if (changed) release(time + b * bar);
      for (let tick = 0; tick < 16; tick++) {
        const at = time + b * bar + (tick * beat) / 4;
        for (const { voice, grid } of drums) if (grid[tick]) events.push({ time: at, voice, velocity: grid[tick] });
        if (section.padLine) hit('pad', tick, at, b);
        else for (const [pitch, velocity] of padNotes(section.pad, root, minor, tick, changed)) ring('pad', at, pitch, velocity);
        if (section.bassLine) hit('bass', tick, at, b);
        else if (section.bass && tick % BASS_EVERY[section.bass] === 0) ring('bass', at, root, 1);
      }
    }
    time += bars * bar;
  }
  release(time);
  return { title: song.title, beat, countInBeats, sections, events, duration: time };
}

// One part on its own, for looping while it's edited.
export const compilePart = (song: Song, section: Section, patterns: Pattern[]) => compile({ ...song, countIn: 0, sections: [section] }, patterns);

// A countdown runs like a song: its music loops until the time is up.
export function compileCountdown({ music, seconds, title }: Countdown, patterns: Pattern[]): Track {
  if (!music) return { title, beat: 1, countInBeats: 0, sections: [], events: [], duration: seconds };
  const rounds = Math.ceil(seconds / songLength(music));
  const track = compile({ ...music, sections: Array.from({ length: rounds }, () => music.sections).flat() }, patterns);
  const events = track.events.filter((e) => e.time < seconds).map((e) => (e.end === undefined ? e : { ...e, end: Math.min(e.end, seconds) }));
  return { ...track, events, duration: seconds };
}

export function lookOf(song: Song, { visuals: v }: Section): Look {
  const mine = chosen(v);
  const words = mine.words ?? songWords(song.visuals, v);
  const { color, paper } = INKS[song.visuals.ink ?? 'amber'] ?? INKS.amber;
  return {
    scene: mine.scene ?? chosen(song.visuals).scene ?? 'constellation', words, background: backgroundOf(words, v.outline ?? song.visuals.outline), effect: v.visualEffect ?? 'none',
    ink: color, paper, lit: song.visuals.theme === 'light', color: song.visuals.tint === 'color',
    images: v.visuals ?? [], every: v.visualMode === 'beat' ? 'beat' : 'bar', clip: v.videoClip, clipVolume: Math.min(1, (v.videoClipVolume ?? 100) / 100),
  };
}

export function lineEnds(section: Section, count: number): number[] {
  const weights = Array.from({ length: count }, (_, i) => section.lineWeights?.[i] ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let sum = 0;
  return weights.map((w) => (sum += w) / total);
}

export const barCount = (song: Song, section: Section) => barsOf(progressionOf(song, section)).length * section.repeats;
export const songLength = (song: Song) => (song.sections.reduce((n, s) => n + barCount(song, s), 0) * 240) / song.bpm;

export interface Moment {
  countIn: number | null; // 1 to 4 while counting in
  sectionIndex: number;
  section: TrackSection;
  bar: number;
  beat: number;
  line: number;
  current: string[];
  first: number; // position of current[0] in the section
  next: string[];
  nextChord: string | null; // the next chord that's different, or the next section's first
}

// What to show at a point in the song. Lines spread evenly over their section
// unless some were made longer or shorter,
// and enough are shown at once to cover about four bars, up to four lines.
// `from` is the section that follows the count-in, if it isn't the first.
export function momentAt(track: Track, position: number, from = 0): Moment {
  const wholeBeat = Math.max(0, Math.floor(position / track.beat + 1e-6));
  const counting = wholeBeat < track.countInBeats;
  let sectionIndex = counting ? from : track.sections.findIndex((s) => position < s.end - 1e-6);
  if (sectionIndex < 0) sectionIndex = track.sections.length - 1;
  const section = track.sections[sectionIndex];
  const into = Math.max(0, position - section.start);
  const bar = Math.min(section.bars - 1, Math.floor(into / section.bar + 1e-6));
  const through = into / (section.end - section.start);
  const later = section.lineEnds.findIndex((end) => through < end - 1e-6);
  const line = later < 0 ? Math.max(0, section.lines.length - 1) : later;

  const size = section.lines.length ? Math.min(4, Math.max(1, Math.round((4 * section.lines.length) / section.bars))) : 1;
  const first = Math.floor(line / size) * size;
  const following = track.sections[sectionIndex + 1];
  const next = section.lines.slice(first + size, first + size * 2);

  const chordAt = (b: number) => section.cells[b % section.cells.length];
  let nextChord = counting ? chordAt(0) : following?.cells[0] ?? null;
  for (let b = bar + 1; !counting && b < section.bars; b++) {
    if (chordAt(b) !== chordAt(bar)) { nextChord = chordAt(b); break; }
  }
  return {
    countIn: counting ? (wholeBeat % 4) + 1 : null, sectionIndex, section, bar, beat: wholeBeat % 4, line,
    current: section.lines.slice(first, first + size), first, next: next.length ? next : following?.lines.slice(0, 2) ?? [], nextChord,
  };
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const decoded = new Map<string, Promise<AudioBuffer>>();
// An offline context decodes without waiting for the speaker to wake up.
function loadSound(file: string): Promise<AudioBuffer> {
  if (!decoded.has(file)) {
    const loading = fetch(file)
      .then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.arrayBuffer(); })
      .then((data) => new OfflineAudioContext(2, 1, 48000).decodeAudioData(data));
    loading.catch(() => decoded.delete(file)); // so the next try starts over
    decoded.set(file, loading);
  }
  return decoded.get(file)!;
}

type Band = Record<Voice, { buffer: AudioBuffer; note: number; octave: number }>;
export async function loadBand(song: Song, sounds: Sounds): Promise<Band> {
  const drum = (file: string) => ({ file, note: 0, octave: 0 });
  const kit = sounds.kits[song.kit];
  const wanted = { kick: drum(kit.kick), snare: drum(kit.snare), hh: drum(kit.hh), pad: sounds.pads[song.pad], bass: sounds.basses[song.bass] };
  const loaded = await Promise.all(Object.entries(wanted).map(async ([voice, s]) => [voice, { ...s, buffer: await loadSound(s.file) }]));
  return Object.fromEntries(loaded) as Band;
}

// How long a sound takes to fade in. Some pads take seconds, too slow for a short note.
const rises = new WeakMap<AudioBuffer, number>();
function riseOf(buffer: AudioBuffer): number {
  if (!rises.has(buffer)) {
    const data = buffer.getChannelData(0);
    const size = Math.round(buffer.sampleRate / 50);
    const loud: number[] = [];
    for (let from = 0; from + size <= data.length && loud.length < 200; from += size) { // the first 4 seconds
      let sum = 0;
      for (let i = from; i < from + size; i++) sum += data[i] ** 2;
      loud.push(Math.sqrt(sum / size));
    }
    const enough = Math.max(...loud) * 0.6;
    const at = loud.findIndex((l) => l >= enough);
    rises.set(buffer, at < 3 ? 0 : at / 50);
  }
  return rises.get(buffer)!;
}

// Takes the shortest way to the target note, so a sound keeps its register.
export function rateFor(pitch: number, note: number, octave: number) {
  let shift = pitch - note;
  if (shift > 6) shift -= 12;
  if (shift < -5) shift += 12;
  return 2 ** (shift / 12 + octave);
}

// Notes are handed to the audio system several seconds early, so a busy or
// throttled page can't make the band stumble.
const LOOKAHEAD = 4;
const LOOP_LOOKAHEAD = 0.25; // short, so an edit is heard almost at once
const MASTER_VOLUME = 0.35; // keeps the loudest song, All The Love, just under clipping

export function playNote(ctx: BaseAudioContext, output: AudioNode, band: Band, note: Note, zero: number) {
  const at = zero + note.time;
  const { buffer, note: recorded, octave } = band[note.voice];
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.connect(gain).connect(output);
  source.onended = () => gain.disconnect();
  source.start(at, note.quick ? riseOf(buffer) : 0);
  if (note.pitch === undefined) {
    gain.gain.value = note.velocity;
    return;
  }
  source.playbackRate.value = rateFor(note.pitch, recorded, octave) * 2 ** ((note.up ?? 0) / 12);
  const full = at + (note.attack ?? (note.voice === 'pad' ? 0.15 : 0.012));
  const end = Math.max(zero + note.end!, full);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(note.velocity, full);
  gain.gain.setValueAtTime(note.velocity, end);
  gain.gain.linearRampToValueAtTime(0, end + 0.048);
  source.stop(end + 0.06);
}

export function makeOutput(ctx: BaseAudioContext) {
  const output = ctx.createGain();
  output.gain.value = MASTER_VOLUME;
  output.connect(ctx.destination);
  return output;
}

export class Player {
  track: Track | null = null; // set while playing
  looping = false;
  onEnd = () => {};
  onInterrupt = () => {};
  private ctx: AudioContext | null = null;
  private failedStarts = 0;
  private output!: GainNode;
  private zero = 0;
  private next = 0;
  private timer = 0;
  private started = false;
  private cut: { when: number; at: number; zero: number; next: number; output: GainNode } | null = null; // a jump that's on its way
  private past = { until: 0, zero: 0 }; // the clock before the last jump, for sound still on its way to the speaker
  private band!: Band;
  private round: { done: number; outputs: Record<Voice, GainNode> } | null = null; // while looping. done = how far notes have been handed over

  async play(track: Track, loading: Promise<Band>, start = 0) { // start = the section after the count-in
    if (!(await this.begin(track, loading))) return;
    if (start) this.jump(track.sections[start].start, track.countInBeats * track.beat);
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), 200);
  }

  // Goes round and round until stopped. Use swap to change what it plays.
  async loop(track: Track, loading: Promise<Band>) {
    const ready = this.begin(track, loading);
    this.looping = true; // from the tap on, so it can be stopped while loading
    if (!(await ready)) return;
    const outputs = Object.fromEntries([...DRUMS, 'pad', 'bass'].map((v) => [v, this.voiceOutput()])) as Record<Voice, GainNode>;
    this.round = { done: this.zero, outputs };
    this.scheduleRound();
    this.timer = window.setInterval(() => this.scheduleRound(), 50);
  }

  private voiceOutput() {
    const output = this.ctx!.createGain();
    output.connect(this.output);
    return output;
  }

  private scheduleRound() {
    const { round, track, zero } = this;
    if (!round || !track) return;
    const { duration } = track;
    const now = this.ctx!.currentTime;
    const horizon = now + LOOP_LOOKAHEAD;
    const from = Math.max(round.done, now); // after a stall, skip what was missed
    for (let start = zero + Math.floor((from - zero) / duration) * duration; start < horizon; start += duration) {
      for (const e of track.events) if (start + e.time >= from && start + e.time < horizon) playNote(this.ctx!, round.outputs[e.voice], this.band, e, start);
    }
    round.done = Math.max(round.done, horizon);
  }

  // Changes the loop while it plays, without losing its place. Drum hits just
  // follow the new beat, and a changed pad or bass is cut and picked up midway.
  // Another part starts from its first bar.
  swap(track: Track) {
    const { round, track: old } = this;
    if (!round || !old) return;
    const at = round.done;
    const same = track.sections[0].id === old.sections[0].id;
    const into = (((at - this.zero) % old.duration) * track.beat / old.beat) % (same ? track.duration : track.beat * 4);
    this.zero = at - into;
    this.track = track;
    for (const voice of ['pad', 'bass'] as const) {
      const notes = (t: Track) => JSON.stringify(t.events.filter((e) => e.voice === voice));
      if (notes(track) === notes(old)) continue;
      const output = round.outputs[voice];
      output.gain.setTargetAtTime(0, at, 0.015);
      setTimeout(() => output.disconnect(), 600);
      round.outputs[voice] = this.voiceOutput();
      for (const e of track.events) if (e.voice === voice && e.time < into && e.end! > into + 0.1) playNote(this.ctx!, round.outputs[voice], this.band, { ...e, time: into }, this.zero);
    }
  }

  // Call straight from a tap. Browsers block sound otherwise.
  private async begin(track: Track, loading: Promise<Band>) {
    this.stop();
    this.track = track;
    // Play even when the iPhone's silent switch is on. After a failed start, let
    // the phone choose, in case that was the problem.
    const retry = this.failedStarts % 2 === 1;
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = retry ? 'auto' : 'playback';
    this.ctx ??= this.newContext(retry);
    const { ctx } = this;
    const resumed = ctx.resume();
    const band = await Promise.race([
      loading.catch((e) => { throw new Error(`A sound didn't load (${e.message}). Connect once so it can be saved.`); }),
      wait(15000).then(() => { throw new Error("The sounds didn't load. Try again."); }),
    ]);
    await Promise.race([resumed, wait(3000)]);
    await this.checkClock(ctx);
    if (this.track !== track) return false; // stopped while loading

    this.band = band;
    this.output = makeOutput(ctx);
    this.zero = ctx.currentTime + 0.15;
    this.next = 0;
    this.past = { until: 0, zero: 0 };
    this.started = true;
    return true;
  }

  private schedule() {
    const { ctx, track } = this;
    if (!ctx || !track) return;
    this.finishJump();
    const { cut } = this;
    const horizon = ctx.currentTime + LOOKAHEAD;
    const { events } = track;
    const until = cut ? cut.at - 1e-6 : Infinity;
    while (this.next < events.length && events[this.next].time < until && this.zero + events[this.next].time < horizon) playNote(ctx, this.output, this.band, events[this.next++], this.zero);
    if (cut) while (cut.next < events.length && cut.zero + events[cut.next].time < horizon) playNote(ctx, cut.output, this.band, events[cut.next++], cut.zero);
    if (!cut && ctx.currentTime >= this.zero + track.duration) { this.stop(); this.onEnd(); }
  }

  private finishJump() {
    const { cut } = this;
    if (!cut || this.ctx!.currentTime < cut.when + 0.01) return;
    this.output.disconnect();
    this.past = { until: cut.when, zero: this.zero };
    Object.assign(this, { output: cut.output, zero: cut.zero, next: cut.next, cut: null });
  }

  // At one point in the track, carry on from another without missing a beat.
  // Jumping again before it happens replaces the first jump.
  jump(to: number, at: number) {
    const { ctx, track } = this;
    if (!ctx || !track || !this.started) return;
    this.finishJump();
    this.cut?.output.disconnect();
    const when = this.zero + at;
    const { gain } = this.output;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(MASTER_VOLUME, Math.max(ctx.currentTime, when - 0.005));
    gain.linearRampToValueAtTime(0, when + 0.005);
    const next = track.events.findIndex((e) => e.time >= to - 1e-6);
    this.cut = { when, at, zero: when - to, next: next < 0 ? track.events.length : next, output: makeOutput(ctx) };
    this.schedule();
  }

  // The next start of a bar, far enough ahead to still be scheduled.
  get nextBar() {
    const { track, ctx } = this;
    if (!track || !ctx || !this.started) return 0;
    this.finishJump();
    const { cut } = this;
    const bar = track.beat * 4;
    const now = ctx.currentTime - this.zero;
    if (cut && now < cut.at - 0.03) return cut.at;
    return Math.min(track.duration, Math.max(track.countInBeats * track.beat, Math.ceil((now + 0.05) / bar) * bar));
  }

  private newContext(retry: boolean) {
    const ctx = new AudioContext(retry ? {} : { latencyHint: 'playback' });
    ctx.addEventListener('statechange', () => { if (this.started && ctx === this.ctx && ctx.state !== 'running') this.onInterrupt(); });
    return ctx;
  }

  // An iPhone can leave the audio system asleep, or call it running while its
  // clock stands still. Drop it then, so the next tap starts with a fresh one.
  private async checkClock(ctx: AudioContext) {
    const before = ctx.currentTime;
    for (let i = 0; i < 20 && ctx.currentTime === before; i++) await wait(100);
    if (ctx.currentTime !== before) return;
    const { state } = ctx;
    this.ctx = null;
    this.failedStarts++;
    ctx.close().catch(() => {});
    throw new Error(`The phone didn't start the sound (${state}). Tap play again.`);
  }

  // Carry on after the phone paused the audio (screen lock, call, other app).
  resume() { return this.ctx?.resume(); }

  stop() {
    clearInterval(this.timer);
    this.track = null;
    this.round = null;
    this.looping = false;
    if (!this.started) return;
    this.started = false;
    const outputs = [this.output, ...(this.cut ? [this.cut.output] : [])];
    this.cut = null;
    for (const { gain } of outputs) { gain.cancelScheduledValues(0); gain.setTargetAtTime(0, this.ctx!.currentTime, 0.015); }
    setTimeout(() => outputs.forEach((o) => o.disconnect()), 200);
  }

  get running() { return this.started; }
  get paused() { return this.started && this.ctx!.state !== 'running'; }

  // Seconds into the track that are coming out of the speaker right now.
  get position() {
    if (!this.started) return 0;
    const heard = this.ctx!.currentTime - (this.ctx!.outputLatency || 0);
    if (this.round) return Math.max(0, heard - this.zero) % this.track!.duration;
    if (heard < this.past.until) return heard - this.past.zero;
    return heard - (this.cut && heard >= this.cut.when ? this.cut.zero : this.zero);
  }

  get jumping() { return Boolean(this.cut && this.ctx!.currentTime - (this.ctx!.outputLatency || 0) < this.cut.when);
  }
}
