// The one place anything is played, from one song on a phone to a whole show with a
// TV. What's playing, what's next, and buttons for everything the keys can do.
import { useEffect, useReducer, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { loadBand } from './engine.ts';
import type { Player } from './engine.ts';
import { fetchMedia, keyOf, neededMedia, useMedia, useSharing } from './media.ts';
import type { SetList, Song } from './model.ts';
import { Levels, Meter, Rule, clock } from './parts.tsx';
import { Playing, useKeepAwake } from './Playing.tsx';
import { PhoneRemote } from './PhoneRemote.tsx';
import { KEYS, Show, lineUp } from './show.ts';
import type { ShowItem, ShowOptions } from './show.ts';
import { Stage } from './stage.ts';
import { getLibrary } from './store.ts';
import { CRT, FLAT, openTv, setTvPicture, tvPicture, tvShape } from './tvWindow.ts';
import type { TvPicture } from './tvWindow.ts';
import { sinceHit } from './hits.ts';

// A phone has no room for the TV's picture, and nothing to plug a TV into.
const phone = matchMedia('(max-width: 760px)');
function usePhone() {
  const [is, setIs] = useState(phone.matches);
  useEffect(() => { const change = () => setIs(phone.matches); phone.addEventListener('change', change); return () => phone.removeEventListener('change', change); }, []);
  return is;
}

// Made by the tap that starts it, because phones only allow sound straight from a tap.
let made: { hash: string; show: Show; back: string } | null = null;

export function startPlaying(player: Player, set: SetList, songs: Song[], hash: string, options: ShowOptions) {
  const library = getLibrary();
  const show = new Show(lineUp(set, songs, library), library, player, { ...options, clips: !phone.matches });
  made = { hash, show, back: location.hash };
  show.begin();
  location.hash = hash;
}

// `single` is one song on its own. Otherwise it's a whole set.
export function PlayScreen({ player, set, songs, single, options, offline }: { player: Player; set: SetList; songs: Song[]; single?: boolean; options?: ShowOptions; offline: string }) {
  const [{ show, back }] = useState(() => {
    const ready = made?.hash === location.hash ? made : null;
    made = null;
    return ready ?? { show: new Show(lineUp(set, songs, getLibrary()), getLibrary(), player, { ...options, clips: !phone.matches }), back: '' };
  });
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [started, setStarted] = useState(single || show.playing);
  const small = usePhone();
  useKeepAwake();

  useEffect(() => {
    show.onChange = () => { if (show.playing) setStarted(true); refresh(); };
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 't' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { openTv(); return; }
      if (!KEYS.includes(e.key)) return;
      e.preventDefault();
      if (!e.repeat) show.press(e.key);
    };
    // Space would press a focused button as well as starting the song.
    const letGo = () => (document.activeElement as HTMLElement | null)?.blur?.();
    document.addEventListener('keydown', key);
    document.addEventListener('click', letGo);
    // Closing or reloading this window would stop the show, so the browser asks first.
    const guard = (e: BeforeUnloadEvent) => { if (show.playing) e.preventDefault(); };
    addEventListener('beforeunload', guard);
    const clockTick = setInterval(refresh, 1000);
    return () => { clearInterval(clockTick); removeEventListener('beforeunload', guard); document.removeEventListener('keydown', key); document.removeEventListener('click', letGo); show.close(); };
  }, [show]);

  const { items, item, index, playing, interrupted } = show;
  const have = useMedia();
  const here = needed(items).filter((n) => have.has(keyOf(n))).length;
  useEffect(() => { if (!phone.matches) fetchMedia(needed(items)); }, [items]); // a phone waits to be asked
  useEffect(() => show.reload(), [show, here]); // files that just arrived

  const next = items[index + 1];
  // What will really come next: anything that can't play here is skipped.
  const coming = items.slice(index + 1).find((i) => i.stage && (!i.video || have.has(keyOf(i.video.file))));
  const parts = item?.kind === 'song' ? item.track?.sections ?? [] : [];
  const part = parts[show.part];
  // Going back is one step in the browser's history when that's where this came from.
  const leave = back ? { href: back, onClick: (e: MouseEvent) => { e.preventDefault(); history.back(); } } : { href: single ? `#/song/${set.id}` : `#/set/${set.id}` };
  // Two versions can disagree about what to draw, so get both windows onto the same one.
  const differs = show.tvOpen && show.tvDiffers;
  const match = () => { openTv()?.location.reload(); location.reload(); };
  return (
    <div className={`show${playing ? '' : ' stopped'}`}>
      <header className="show-top">
        {(single || !playing) && <a {...leave}>← {single ? 'Back' : set.title}</a>}
        <b>{item?.title ?? 'Empty set'}</b>
        {show.error && <span className="warn" role="alert">{show.error}</span>}
        {!small && differs && <button className="warn" disabled={playing} onClick={match}>{playing ? 'TV is on another version. Stop to fix it' : 'TV is on another version. Reload both'}</button>}
        {!small && !differs && <button className={show.tvOpen || single ? '' : 'warn'} onClick={openTv}>{!show.tvOpen ? 'TV off. Open it' : show.tvFull ? 'TV on' : 'TV on. Click it to fill the screen'}</button>}
      </header>
      <div className="show-main">
        {interrupted && <button className="primary" onClick={() => show.press(' ')}>Something paused the sound. Tap to continue.</button>}
        {!started && <Ready show={show} offline={offline} small={small} />}
        {started && item?.track && item.kind === 'song' && <Playing key={item.id} track={item.track} player={player} upNext={coming?.title ?? 'end'} part={show.part} queued={show.queued} counting={Boolean(player.track)} />}
        {started && item && item.kind !== 'song' && (
          <>
            <Rule>{item.kind}</Rule>
            <p className="huge"><Time show={show} total={item.countdown?.seconds} /></p>
            <p className="dim">{coming ? `Then ${coming.title}` : 'Last one'}{item.video?.loop && '. This one repeats until you move on.'}</p>
            {item.video?.notes && <p className="script">{item.video.notes}</p>}
          </>
        )}
      </div>
      <nav className="transport" aria-label="Playback">
        {!single && <button aria-label="Previous in the set" disabled={index === 0} onClick={() => show.press('ArrowLeft')}>‹<small>Set</small></button>}
        <button aria-label="Previous part" disabled={parts.length < 2} onClick={() => show.press('ArrowDown')}>‹<small>Part</small></button>
        <button className="primary go" disabled={!item?.stage} onClick={() => show.press(' ')}>
          {interrupted ? 'Continue' : playing ? 'Stop' : started && part && show.part > 0 ? `Start from ${part.name}` : 'Start'}
        </button>
        <button aria-label="Next part" disabled={parts.length < 2} onClick={() => show.press('ArrowUp')}>›<small>Part</small></button>
        {!single && <button aria-label="Next in the set" disabled={!next} onClick={() => show.press('ArrowRight')}>›<small>Set</small></button>}
        {!playing && started && item?.song && part && (
          <div className="after">
            {show.part > 0 && <button onClick={() => { show.toPart(0); show.press(' '); }}>From the top</button>}
            <a className="button" href={`#/song/${item.song.id}/${part.id}`}>Edit {part.name}</a>
          </div>
        )}
      </nav>
      <aside className="show-side">
        {!small && <><Mirror show={show} here={here} />{show.tvOpen && <TvSettings show={show} />}<PhoneRemote show={show} title={single ? item?.title ?? '' : set.title} /><Signals show={show} /></>}
        {!single && (
          <ol aria-label="Set">
            {items.map((it, i) => (
              <li key={it.id}><button className={i === index ? 'on' : it.stage ? '' : 'missing'} onClick={() => show.go(i)}>{it.title}{it.kind !== 'song' && ` (${it.kind})`}</button></li>
            ))}
          </ol>
        )}
        {parts.length > 1 && <Parts show={show} names={parts.map((p) => p.name)} />}
        {!small && <p className="dim">Keys: Space starts and stops. {!single && '← → move through the set. '}↑ ↓ move through the parts. T opens the TV window, and T again fills the screen.</p>}
      </aside>
    </div>
  );
}

// Fits the picture to the TV. It all works while playing, so it can be tuned by eye.
const EDGES = [0, 2, 4, 6, 8, 10];
function TvSettings({ show }: { show: Show }) {
  const [open, setOpen] = useState(false);
  const picture = tvPicture();
  const set = (change: Partial<TvPicture>) => { setTvPicture({ ...picture, ...change }); show.onChange(); };
  useEffect(() => () => show.showCard(false), [show]); // never left on the TV with no way to turn it off
  return (
    <div className="tv-settings">
      <button aria-expanded={open} onClick={() => { if (open) show.showCard(false); setOpen(!open); }}>{open ? 'Close TV settings' : 'TV settings'}</button>
      {open && (
        <>
          <Levels label="Screen" value={picture.screen === 'crt' ? 1 : 0} names={['Flat, projector', 'Old 4:3 TV']} onChange={(i) => set(i ? CRT : FLAT)} />
          <Levels label="Edges, %" value={EDGES.indexOf(picture.edges)} names={EDGES.map(String)} onChange={(i) => set({ edges: EDGES[i] })} />
          <Levels label="Videos" value={picture.whole ? 0 : 1} names={['Show all', 'Fill']} onChange={(i) => set({ whole: i === 0 })} />
          <Levels label="Test card" value={show.card ? 1 : 0} names={['Off', 'On']} onChange={(i) => show.showCard(i === 1)} />
          {show.card && <p className="dim">Go up in edges until you can see the whole outline on the TV.</p>}
        </>
      )}
    </div>
  );
}

// Tap a part to start from it, or to go there at the next bar while playing.
function Parts({ show, names }: { show: Show; names: string[] }) {
  const [now, setNow] = useState(show.partNow);
  useFrame(() => { if (show.partNow !== now) setNow(show.partNow); });
  return <ol className="part-list" aria-label="Parts">{names.map((name, i) => <li key={i}><button className={i === now ? 'on' : ''} onClick={() => show.toPart(i)}>{name}</button></li>)}</ol>;
}

const needed = (items: ShowItem[]) => neededMedia(items.flatMap((i) => i.song ?? []), items.flatMap((i) => i.video ?? []));

// Checked once before the show starts.
function Ready({ show, offline, small }: { show: Show; offline: string; small: boolean }) {
  const have = useMedia();
  const [sounds, setSounds] = useState('loading…');
  const [test, setTest] = useState('');
  const songs = show.items.flatMap((i) => i.song ?? []);
  const { getting } = useSharing();
  const wanted = needed(show.items);
  const missing = wanted.filter((n) => !have.has(keyOf(n)));
  useEffect(() => {
    Promise.all(songs.map((s) => loadBand(s, getLibrary().sounds))).then(() => setSounds('ready'), (e) => setSounds(`NOT ready: ${e.message}`));
  }, []);
  return (
    <>
      <Rule>Ready for show</Rule>
      <dl className="rows">
        <dt>Sounds</dt><dd>{sounds}</dd>
        <dt>Offline</dt><dd>{offline}</dd>
        {!small && <><dt>TV window</dt><dd>{show.tvOpen ? 'open' : 'not open yet'}</dd></>}
        <dt>Videos, images</dt><dd>{missing.length ? `${wanted.length - missing.length} of ${wanted.length} on this device${getting ? `, downloading ${getting.percent}%` : ''}` : 'all on this device'}</dd>
      </dl>
      {!small && <button onClick={openTv}>Open the TV window</button>}
      <button onClick={() => { setTest('Playing. Is it coming from the right speaker?'); show.testSound().catch((e) => setTest(e.message)); }}>Test the sound</button>
      {test && <p className="dim">{test}</p>}
      {missing.length > 0 && !getting && (
        <>
          {small && <button onClick={() => fetchMedia(missing)}>Get the missing files</button>}
          <p className="dim">Missing videos are skipped, and missing images are replaced by the song's drawn style. Add them on the <a href="#/media">Media page</a>.</p>
          <details><summary>What's missing</summary><p className="dim">{missing.join(', ')}</p></details>
        </>
      )}
      <p className="dim">This set is locked as it is now. Leave and come back to pick up later edits.</p>
    </>
  );
}

function useFrame(draw: () => void) {
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    let frame = 0;
    const tick = () => { latest.current(); frame = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);
}

function Time({ show, total }: { show: Show; total?: number }) {
  const text = useRef<HTMLSpanElement>(null);
  useFrame(() => { if (text.current) text.current.textContent = clock(total === undefined ? show.position : Math.max(0, total - show.position)); });
  return <span ref={text} />;
}

function Mirror({ show, here }: { show: Show; here: number }) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const item = show.item?.stage ?? null;
  useEffect(() => { const s = new Stage(root.current!, () => show.videoShowing); root.current!.append(show.screen); stage.current = s; return () => { s.close(); stage.current = null; }; }, [show]);
  useEffect(() => stage.current?.set(item), [item, here]);
  const { whole } = tvPicture();
  useEffect(() => stage.current?.fit({ edges: 0, whole }), [show, whole]);
  useFrame(() => stage.current?.draw(show.live, show.position, show.card));
  return <div className="preview" style={{ aspectRatio: tvShape() }} ref={root} />;
}

const VOICES = ['kick', 'snare', 'hh', 'pad', 'bass'] as const;
function Signals({ show }: { show: Show }) {
  const root = useRef<HTMLDivElement>(null);
  useFrame(() => {
    const { track } = show.item ?? {};
    root.current?.querySelectorAll<HTMLElement>('.meter i').forEach((m, i) => m.style.setProperty('--v', String(track && show.live ? Math.max(0, 1 - sinceHit(track, VOICES[i], show.position) / 0.35) : 0)));
  });
  return <div className="signals" ref={root}>{VOICES.map((v) => <div key={v} style={{ color: `var(--${v})`, display: 'contents' }}><span style={{ color: `var(--${v})` }}>{v === 'hh' ? 'hats' : v}</span><span style={{ color: `var(--${v})` }}><Meter value={0} /></span></div>)}</div>;
}
