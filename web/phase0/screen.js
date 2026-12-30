// Lyrics and chords, shared by the phone page and the stage page.
import { lyricsAt } from './engine.js';

const label = (name) => name.replace(/(\d+)$/, ' $1');

export function makeScreen(root, track) {
  root.innerHTML = `
    <div class="bar"><span class="section"></span><span class="dim upcoming"></span></div>
    <div class="chords"></div>
    <div class="lyrics"><div class="big" hidden></div><div class="now"></div><div class="next"></div></div>
    <progress max="1" value="0"></progress>`;
  const $ = (s) => root.querySelector(s);
  let last = '';
  return (position) => {
    $('progress').value = Math.min(1, Math.max(0, position / track.duration));
    const at = lyricsAt(track, position);
    const key = [at.countIn, at.sectionIndex, at.bar, at.line].join();
    if (key === last) return;
    last = key;
    const following = track.sections[at.sectionIndex + 1];
    $('.section').textContent = label(at.section.name);
    $('.upcoming').textContent = following ? `Next: ${label(following.name)}` : 'Last section';
    $('.chords').replaceChildren(...at.section.chords.map((c, i) => element('span', c.symbol, at.countIn === null && i === at.chordIndex)));
    $('.big').hidden = at.countIn === null;
    $('.big').textContent = at.countIn ?? '';
    const lines = at.current.length ? at.current : at.countIn === null ? ['♪'] : [];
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
