// The rehearsal screen: big lyrics, current and next chord, hands free.
import { useEffect, useRef, useState } from 'react';
import { momentAt } from './engine.ts';
import type { Moment, Player, Track } from './engine.ts';
import { Meter, clock } from './parts.tsx';

export const lyricDelay = {
  get: () => Number(localStorage.getItem('lyricDelay') ?? 0),
  set: (ms: number) => localStorage.setItem('lyricDelay', String(ms)),
};

export function useKeepAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let over = false;
    // The browser drops the lock whenever the page is hidden, so ask again.
    const ask = async () => {
      if (document.hidden || over) return;
      const got = await navigator.wakeLock?.request('screen').catch(() => null);
      if (over) got?.release(); else lock = got ?? null;
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { over = true; document.removeEventListener('visibilitychange', ask); lock?.release(); };
  }, []);
}

// In a show there's no Stop button, because the keyboard runs it.
export function Playing({ track, player, upNext, onStop, part = 0, queued = null }: { track: Track; player: Player; upNext: string; part?: number; queued?: number | null; onStop?: (sectionId: string) => void }) {
  const [now, setNow] = useState<{ moment: Moment; position: number }>(() => ({ moment: momentAt(track, 0, part), position: 0 }));
  const [interrupted, setInterrupted] = useState(false);
  const last = useRef('');
  useKeepAwake();

  useEffect(() => {
    if (onStop) player.onInterrupt = () => setInterrupted(true);
    let frame = 0;
    const tick = () => {
      const position = Math.max(0, player.position - lyricDelay.get() / 1000);
      const moment = momentAt(track, position, part);
      const key = [moment.countIn, moment.sectionIndex, moment.bar, moment.beat, moment.line].join();
      if (key !== last.current) { last.current = key; setNow({ moment, position }); }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(frame); if (onStop) player.onInterrupt = () => {}; };
  }, [track, player, part]);

  const { moment: m, position } = now;
  const counting = m.countIn !== null;
  const following = track.sections[m.sectionIndex + 1];
  const cell = m.bar % m.section.cells.length;
  const done = Math.min(1, position / track.duration);
  return (
    <main className={onStop ? 'player' : 'player in-show'}>
      <div className="status">
        <span>Part</span><span>{m.section.name}</span>{queued === null ? <span className="dim">→ {following?.name ?? upNext}</span> : <span className="queued">⇥ {track.sections[queued].name}</span>}
        <span>Bar</span><Meter value={counting ? 0 : (m.bar + 1) / m.section.bars} /><span>{counting ? 0 : m.bar + 1}/{m.section.bars}</span>
        <span>Beat</span><span className="beats">{[0, 1, 2, 3].map((b) => <b key={b} className={b === m.beat ? 'on' : ''} />)}</span><span>{clock(position)}</span>
      </div>
      <div className={m.section.cells.length > 4 ? 'chords many' : 'chords'}>
        <div className="cells" style={{ ['--n' as string]: Math.min(4, m.section.cells.length) }}>
          {m.section.cells.map((c, i) => <span key={i} className={!counting && i === cell ? 'on' : ''}>{c}</span>)}
        </div>
        <span className="then">{m.nextChord ?? 'end'}</span>
      </div>
      <div className="lyrics">
        {counting && player.track && <div className="big">{m.countIn}</div>}
        <div className="now">
          {m.current.map((l, i) => <p key={m.first + i} className={!counting && m.first + i === m.line ? 'on' : ''}>{l}</p>)}
          {!m.current.length && !counting && <p>[ {m.section.name} ]</p>}
        </div>
        <div className="next">{m.next.map((l, i) => <p key={i}>{l}</p>)}</div>
      </div>
      <div className="status"><span>Prog</span><Meter value={done} /><span>{Math.round(done * 100)}%</span></div>
      {onStop && (interrupted
        ? <button className="primary" onClick={() => { player.resume(); setInterrupted(false); }}>The phone paused the sound. Tap to continue.</button>
        : <button onClick={() => onStop(m.section.id)}>Stop</button>)}
    </main>
  );
}
