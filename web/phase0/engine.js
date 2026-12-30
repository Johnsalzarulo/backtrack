// Turns a BackTrack song into a timed list of notes and plays it with Web Audio.
// The note rules match Generators.swift, Clock.swift, and AudioEngine.swift.

const NOTES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function parseChord(symbol) {
  const m = /^([A-G])([#b]?)(m?)$/.exec(symbol);
  if (!m) throw new Error(`Can't read chord "${symbol}"`);
  const root = (NOTES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  return { symbol, root, minor: m[3] === 'm' };
}

function parseGrid(grid) {
  return [...grid.replace(/\s/g, '')].slice(0, 16).map((c) => (/[XO]/.test(c) ? 1 : /[xo]/.test(c) ? 0.35 : 0));
}

function padNotes(level, chord, tick, changed) {
  const third = (chord.root + (chord.minor ? 3 : 4)) % 12;
  const fifth = (chord.root + 7) % 12;
  if (level === 1 && tick === 0 && changed) return [[chord.root, 0.55], [fifth, 0.55]];
  if (level === 2 && tick % 4 === 0) return [[chord.root, 0.45], [third, 0.45], [fifth, 0.45]];
  if (level === 3 && tick % 2 === 0) return [[[chord.root, third, fifth][(tick / 2) % 3], 0.5]];
  return [];
}

function bassNotes(level, chord, tick) {
  const every = { 1: 16, 2: 8, 3: 4 }[level];
  return every && tick % every === 0 ? [[chord.root, 1]] : [];
}

// Every sample is a C. Take the shortest way to the target note.
function rateFor(pitchClass) {
  return 2 ** ((pitchClass > 6 ? pitchClass - 12 : pitchClass) / 12);
}

// Times are in seconds from the start of the count-in.
export function compile({ song, patterns }) {
  const beat = 60 / song.bpm;
  const bar = beat * 4;
  const grids = Object.fromEntries(
    patterns.map((p) => [p.name, { kick: parseGrid(p.kick), snare: parseGrid(p.snare), hh: parseGrid(p.hh) }]),
  );
  const events = [];
  const sections = [];

  const countInBeats = (song.countIn ?? 0) * 4;
  for (let i = 0; i < countInBeats; i++) {
    events.push({ time: i * beat, voice: 'hh', velocity: i % 4 === 0 ? 1 : 0.55, countIn: true });
  }

  // Pads and bass ring until the chord changes, or until the Mac app's voice
  // pool (8 pads, 4 bass) would have reused their slot.
  const ringing = { pad: [], bass: [] };
  const poolSize = { pad: 8, bass: 4 };
  const release = (time) => {
    for (const notes of Object.values(ringing)) {
      for (const note of notes) note.end = time;
      notes.length = 0;
    }
  };
  const ring = (voice, time, [pitchClass, velocity]) => {
    const note = { time, voice, velocity, pitchClass, rate: rateFor(pitchClass), end: Infinity };
    const notes = ringing[voice];
    if (notes.length === poolSize[voice]) notes.shift().end = time;
    notes.push(note);
    events.push(note);
  };

  let time = countInBeats * beat;
  for (const name of song.structure) {
    const part = song.parts[name];
    const chords = part.chords.map(parseChord);
    const bars = chords.length * (part.repeats ?? 1);
    const lines = (part.lyrics ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
    sections.push({ name, start: time, end: time + bars * bar, bars, bar, chords, lines });
    release(time);

    let previous = null;
    for (let b = 0; b < bars; b++) {
      const chord = chords[b % chords.length];
      const changed = !previous || chord.root !== previous.root || chord.minor !== previous.minor;
      if (changed && previous) release(time + b * bar);
      previous = chord;
      for (let tick = 0; tick < 16; tick++) {
        const at = time + b * bar + (tick * beat) / 4;
        for (const voice of ['kick', 'snare', 'hh']) {
          const velocity = grids[part.pattern]?.[voice][tick];
          if (velocity) events.push({ time: at, voice, velocity });
        }
        for (const n of padNotes(part.pad ?? 0, chord, tick, changed)) ring('pad', at, n);
        for (const n of bassNotes(part.bass ?? 0, chord, tick)) ring('bass', at, n);
      }
    }
    time += bars * bar;
  }
  release(time);
  return { name: song.name, key: song.key, bpm: song.bpm, beat, countInBeats, sections, events, duration: time };
}

// What to show at a point in the song. Lines spread evenly over their section,
// and enough are shown at once to cover about four bars.
export function lyricsAt(track, position) {
  const beatInCountIn = Math.floor(position / track.beat);
  if (beatInCountIn < track.countInBeats) {
    return { countIn: (Math.max(beatInCountIn, 0) % 4) + 1, sectionIndex: 0, section: track.sections[0], nextChord: track.sections[0].chords[0], ...group(track, 0, 0) };
  }
  let sectionIndex = track.sections.findIndex((s) => position < s.end - 1e-6);
  if (sectionIndex < 0) sectionIndex = track.sections.length - 1;
  const section = track.sections[sectionIndex];
  const bar = Math.min(section.bars - 1, Math.max(0, Math.floor((position - section.start) / section.bar + 1e-6)));
  const progress = (position - section.start) / (section.end - section.start);
  const line = Math.min(section.lines.length - 1, Math.max(0, Math.floor(progress * section.lines.length + 1e-6)));
  const nextChord = bar + 1 < section.bars ? section.chords[(bar + 1) % section.chords.length] : track.sections[sectionIndex + 1]?.chords[0] ?? null;
  return { countIn: null, sectionIndex, section, bar, chordIndex: bar % section.chords.length, nextChord, line, ...group(track, sectionIndex, line) };
}

function group(track, sectionIndex, line) {
  const section = track.sections[sectionIndex];
  const size = section.lines.length ? Math.max(1, Math.round(4 / (section.bars / section.lines.length))) : 1;
  const first = Math.floor(Math.max(line, 0) / size) * size;
  const current = section.lines.slice(first, first + size);
  let next = section.lines.slice(first + size, first + size * 2);
  let nextSection = null;
  if (!next.length) {
    nextSection = track.sections[sectionIndex + 1] ?? null;
    next = nextSection?.lines.slice(0, 2) ?? [];
  }
  return { current, first, next, nextSection };
}

// Notes are handed to the audio system several seconds early, so a busy or
// throttled page can't make the band stumble.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const LOOKAHEAD = 4;
const MASTER_VOLUME = 0.42; // just under clipping at the loudest moment

export class Player {
  constructor(track, files) {
    this.track = track;
    this.files = files; // { kick: ArrayBuffer, ... }
    this.onEnd = () => {};
    this.onInterrupt = () => {};
    this.playing = false;
    this.failedStarts = 0;
    this.stats = null;
  }

  // Call from a tap or key press. Browsers block sound until then.
  async play(from = 0) {
    if (this.playing) return;
    this.playing = true;
    // Play even when the iPhone's silent switch is on.
    // After a failed start, let the phone choose, in case that was the problem.
    if (navigator.audioSession) navigator.audioSession.type = this.failedStarts % 2 ? 'auto' : 'playback';
    if (!this.ctx) {
      this.ctx = new AudioContext(this.failedStarts % 2 ? {} : { latencyHint: 'playback' });
      this.ctx.addEventListener('statechange', () => {
        if (this.playing && this.started && this.ctx.state !== 'running') {
          this.stats.interruptions++;
          this.onInterrupt();
        }
      });
    }
    const resumed = this.ctx.resume();
    this.buffers ??= await Promise.race([
      decode(this.files),
      wait(8000).then(() => { throw new Error("The phone couldn't read the sound files. Tap play again."); }),
    ]);
    await Promise.race([resumed, wait(3000)]);
    if (!this.playing) return; // stopped while loading
    await this.checkClock();
    if (!this.playing) return;

    this.output = this.ctx.createGain();
    this.output.gain.value = MASTER_VOLUME;
    this.output.connect(this.ctx.destination);
    this.zero = this.ctx.currentTime + 0.15 - from;
    this.next = this.track.events.findIndex((e) => e.time >= from - 1e-6);
    if (this.next < 0) this.next = this.track.events.length;
    this.stats = { late: 0, longestStall: 0, interruptions: 0, wall: performance.now(), audio: this.ctx.currentTime };
    this.lastTick = performance.now();
    this.started = true;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 200);
  }

  // An iPhone can leave the audio system asleep, or call it running while its
  // clock stands still. Drop it then, so the next tap starts with a fresh one.
  async checkClock() {
    const { ctx } = this;
    const before = ctx.currentTime;
    for (let i = 0; i < 20 && ctx.currentTime === before; i++) await wait(100);
    if (ctx.currentTime !== before) return;
    const { state } = ctx;
    this.ctx = null;
    this.failedStarts++;
    ctx.close().catch(() => {});
    throw new Error(`The phone didn't start the sound (${state}). Tap play again.`);
  }

  schedule() {
    const now = performance.now();
    this.stats.longestStall = Math.max(this.stats.longestStall, now - this.lastTick);
    this.lastTick = now;
    const { events, duration } = this.track;
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    while (this.next < events.length && this.zero + events[this.next].time < horizon) this.fire(events[this.next++]);
    if (this.ctx.currentTime >= this.zero + duration) this.finish(true);
  }

  fire(event) {
    const at = this.zero + event.time;
    if (at < this.ctx.currentTime) this.stats.late++;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = this.buffers[event.voice];
    source.connect(gain).connect(this.output);
    source.onended = () => gain.disconnect();
    source.start(at);
    if (event.rate) {
      source.playbackRate.value = event.rate;
      const attack = event.voice === 'pad' ? 0.15 : 0.012;
      const end = this.zero + event.end;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(event.velocity, at + attack);
      gain.gain.setValueAtTime(event.velocity, Math.max(end, at + attack));
      gain.gain.linearRampToValueAtTime(0, Math.max(end, at + attack) + 0.048);
      source.stop(Math.max(end, at + attack) + 0.06);
    } else {
      gain.gain.value = event.velocity;
    }
  }

  stop() {
    if (this.playing) this.finish(false);
  }

  // Carry on after the phone paused the audio (screen lock, call, other app).
  resume() {
    return this.ctx.resume();
  }

  finish(completed) {
    clearInterval(this.timer);
    this.playing = false;
    if (!this.started) return;
    this.started = false;
    const { stats, ctx, output } = this;
    const report = {
      completed,
      late: stats.late,
      interruptions: stats.interruptions,
      failedStarts: this.failedStarts,
      longestStall: Math.round(stats.longestStall),
      // How far the audio clock slipped from real time. Glitches show up here.
      drift: Math.round((ctx.currentTime - stats.audio) * 1000 - (performance.now() - stats.wall)),
      latency: Math.round((ctx.outputLatency || ctx.baseLatency || 0) * 1000),
    };
    output.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    setTimeout(() => output.disconnect(), 200);
    this.onEnd(report);
  }

  // Seconds into the song that are coming out of the speaker right now.
  get position() {
    if (!this.started) return 0;
    return this.ctx.currentTime - (this.ctx.outputLatency || 0) - this.zero;
  }
}

// An offline context decodes without waiting for the speaker to wake up.
async function decode(files) {
  const ctx = new OfflineAudioContext(2, 1, 48000);
  return Object.fromEntries(
    await Promise.all(Object.entries(files).map(async ([k, v]) => [k, await ctx.decodeAudioData(v.slice(0))])),
  );
}

export async function loadAll() {
  const get = async (path, as) => {
    const response = await fetch(path).catch((e) => { throw new Error(`${path} didn't load: ${e.message}`); });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response[as]();
  };
  const voices = ['kick', 'snare', 'hh', 'pad', 'bass'];
  const [data, ...sounds] = await Promise.all([get('song.json', 'json'), ...voices.map((v) => get(`sounds/${v}.wav`, 'arrayBuffer'))]);
  return { track: compile(data), files: Object.fromEntries(voices.map((v, i) => [v, sounds[i]])) };
}

// Saves every file on the device. Resolves once the page works with no internet.
export async function goOffline() {
  if (!('serviceWorker' in navigator)) throw new Error('This browser has no offline support');
  await navigator.serviceWorker.register('sw.js');
  await navigator.serviceWorker.ready;
  navigator.storage?.persist?.();
}
