// Lyrics and chords, shared by the phone page and the stage page.
import { lyricsAt } from './engine.js';

export const label = (name) => name.replace(/(\d+)$/, ' $1');
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function makeScreen(root, track) {
  root.innerHTML = `
    <div class="status">
      <span>Part</span><span class="part"></span><span class="dim upcoming"></span>
      <span>Bar</span><span class="meter"><i class="barmeter"></i></span><span class="barcount"></span>
      <span>Beat</span><span class="beats"><b></b><b></b><b></b><b></b></span><span class="time"></span>
    </div>
    <div class="chords"></div>
    <div class="lyrics"><div class="big" hidden></div><div class="now"></div><div class="next"></div></div>
    <div class="status"><span>Prog</span><span class="meter"><i class="progress"></i></span><span class="percent"></span></div>`;
  const $ = (s) => root.querySelector(s);
  const beats = [...root.querySelectorAll('.beats b')];
  let last = '';
  return (position, playing = true) => {
    const at = lyricsAt(track, position);
    const beat = playing ? Math.floor(position / track.beat + 1e-6) % 4 : -1;
    const done = Math.min(1, Math.max(0, position / track.duration));
    const key = [at.countIn, at.sectionIndex, at.bar, at.line, beat, Math.floor(position)].join();
    if (key === last) return;
    last = key;
    const following = track.sections[at.sectionIndex + 1];
    const counting = at.countIn !== null;
    $('.part').textContent = label(at.section.name);
    $('.upcoming').textContent = following ? `→ ${label(following.name)}` : '→ end';
    $('.barmeter').style.setProperty('--v', counting ? 0 : (at.bar + 1) / at.section.bars);
    $('.barcount').textContent = `${counting ? 0 : at.bar + 1}/${at.section.bars}`;
    beats.forEach((b, i) => b.classList.toggle('on', i === beat));
    $('.time').textContent = clock(Math.max(0, position));
    $('.progress').style.setProperty('--v', done);
    $('.percent').textContent = `${Math.round(done * 100)}%`;
    $('.chords').replaceChildren(...at.section.chords.map((c, i) => element('span', c.symbol, !counting && i === at.chordIndex)), element('span', at.nextChord?.symbol ?? 'end'));
    $('.chords').lastChild.className = 'then';
    $('.big').hidden = !counting;
    $('.big').textContent = at.countIn ?? '';
    const lines = at.current.length ? at.current : counting ? [] : ['[ instrumental ]'];
    $('.now').replaceChildren(...lines.map((l, i) => element('p', l, !at.current.length || at.first + i === at.line)));
    $('.next').replaceChildren(...at.next.map((l) => element('p', l)));
  };
}

function element(tag, text, on = false) {
  const e = document.createElement(tag);
  e.textContent = text;
  e.classList.toggle('on', on);
  return e;
}

// How recently an instrument hit: 1 at the hit, fading to 0 over `length` seconds.
export function makeHits(track) {
  const times = { kick: [], snare: [], hh: [], pad: [], bass: [] };
  for (const e of track.events) times[e.voice].push(e.time);
  return (voice, position, length = 0.25) => {
    const list = times[voice];
    let low = 0;
    let high = list.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (list[middle] <= position) low = middle + 1; else high = middle;
    }
    return low === 0 ? 0 : Math.max(0, 1 - (position - list[low - 1]) / length);
  };
}

// Keeps the screen on while `isOn()` is true. The browser drops the lock
// whenever the page is hidden, so it is asked for again on return.
export function keepAwake(isOn) {
  let lock = null;
  const update = async () => {
    if (isOn() && !document.hidden) {
      if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen').catch(() => null);
    } else {
      await lock?.release();
      lock = null;
    }
  };
  document.addEventListener('visibilitychange', update);
  return update;
}
