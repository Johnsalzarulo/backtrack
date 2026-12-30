// The performer's window: what's playing, what's next, and a small copy of the TV.
import { useEffect, useReducer, useRef, useState } from 'react';
import { loadBand } from './engine.ts';
import { AddMedia } from './Look.tsx';
import { fetchMedia, keyOf, neededMedia, useMedia, useSharing } from './media.ts';
import type { SetList, Song } from './model.ts';
import { Meter, Rule, clock } from './parts.tsx';
import { Playing, useKeepAwake } from './Playing.tsx';
import { KEYS, Show, lineUp } from './show.ts';
import type { ShowItem } from './show.ts';
import { Stage } from './stage.ts';
import { getLibrary } from './store.ts';
import { askForScreens, canAskForScreens, openTv, tvShape } from './tvWindow.ts';
import { sinceHit } from './visuals.ts';

export function ShowScreen({ set, songs, offline }: { set: SetList; songs: Song[]; offline: string }) {
  const [items] = useState(() => lineUp(set, songs, getLibrary()));
  const [show, setShow] = useState<Show | null>(null);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [started, setStarted] = useState(false);
  useKeepAwake();

  useEffect(() => {
    const s = new Show(items, getLibrary());
    s.onChange = () => { if (s.playing) setStarted(true); refresh(); };
    setShow(s);
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 't' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { openTv(); return; }
      if (!KEYS.includes(e.key)) return;
      e.preventDefault();
      if (!e.repeat) s.press(e.key);
    };
    // Space would press a focused button as well as starting the song.
    const letGo = () => (document.activeElement as HTMLElement | null)?.blur?.();
    document.addEventListener('keydown', key);
    document.addEventListener('click', letGo);
    const clockTick = setInterval(refresh, 1000);
    return () => { clearInterval(clockTick); document.removeEventListener('keydown', key); document.removeEventListener('click', letGo); s.close(); };
  }, [items]);

  const have = useMedia();
  const here = needed(items).filter((n) => have.has(keyOf(n))).length;
  useEffect(() => { fetchMedia(needed(items)); }, [items]);
  useEffect(() => show?.reload(), [show, here]); // files that just arrived

  if (!show) return null;
  const { item, index, playing } = show;
  const next = items[index + 1];
  return (
    <div className="show">
      <header className="show-top">
        {!playing && <a href={`#/set/${set.id}`}>← {set.title}</a>}
        <b>{item?.title ?? 'Empty set'}</b>
        {show.error && <span className="warn" role="alert">{show.error}</span>}
        <span className="dim">{playing ? 'Playing' : 'Space to start'}</span>
        {show.tvOpen ? <span className="dim">TV on{!show.tvFull && '. T fills it'}</span> : <button className="warn" onClick={openTv}>TV off. Press T to open</button>}
      </header>
      <div className="show-main">
        {!started && <Ready show={show} offline={offline} />}
        {started && item?.track && item.kind === 'song' && <Playing key={item.id} track={item.track} player={show.player} upNext={next?.title ?? 'end'} part={show.part} queued={show.queued} />}
        {started && item && item.kind !== 'song' && (
          <>
            <Rule>{item.kind}</Rule>
            <p className="huge"><Time show={show} total={item.countdown?.seconds} /></p>
            <p className="dim">{next ? `Then ${next.title}` : 'Last one'}{item.video?.loop && '. This one repeats until you press →'}</p>
            {item.video?.notes && <p className="script">{item.video.notes}</p>}
          </>
        )}
      </div>
      <aside className="show-side">
        <Mirror show={show} here={here} />
        <Signals show={show} />
        <ol>
          {items.map((it, i) => (
            <li key={it.id}><button className={i === index ? 'on' : it.stage ? '' : 'missing'} onClick={() => show.go(i)}>{it.title}{it.kind !== 'song' && ` (${it.kind})`}</button></li>
          ))}
        </ol>
        <p className="dim">Space starts and stops. ← → move through the set. ↑ ↓ move through the parts of a song. T opens the TV window, and T again fills the screen.</p>
      </aside>
    </div>
  );
}

const needed = (items: ShowItem[]) => neededMedia(items.flatMap((i) => i.song ?? []), items.flatMap((i) => i.video ?? []));

// Checked once before the show starts.
function Ready({ show, offline }: { show: Show; offline: string }) {
  const have = useMedia();
  const [sounds, setSounds] = useState('loading…');
  const [test, setTest] = useState('');
  const [ask, setAsk] = useState(false);
  useEffect(() => { canAskForScreens().then(setAsk, () => {}); }, []);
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
        <dt>TV window</dt><dd>{show.tvOpen ? 'open' : 'not open yet'}</dd>
        <dt>Videos, images</dt><dd>{missing.length ? `${wanted.length - missing.length} of ${wanted.length} on this device${getting ? `, downloading ${getting.percent}%` : ''}` : 'all on this device'}</dd>
      </dl>
      <button className="primary" onClick={openTv}>Open the TV window</button>
      {ask && <button onClick={() => askForScreens().catch(() => {}).finally(() => setAsk(false))}>Let the TV window reopen on the TV</button>}
      <button onClick={() => { setTest('Playing. Is it coming from the right speaker?'); show.testSound().catch((e) => setTest(e.message)); }}>Test the sound</button>
      {test && <p className="dim">{test}</p>}
      {missing.length > 0 && !getting && (
        <>
          <p className="dim">Missing videos are skipped, and missing images are replaced by the song's drawn style. Pick your BackTrack folder to add them.</p>
          <AddMedia folder wanted={missing} />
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
  useFrame(() => stage.current?.draw(show.live, show.position));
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
