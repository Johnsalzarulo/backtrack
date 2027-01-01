// The phone: a remote control, and something to read from while playing. The laptop
// runs the show, so nothing stops if this page is closed or the phone dies.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Rule, clock } from './parts.tsx';
import { Playing, useKeepAwake } from './Playing.tsx';
import { LaptopClock } from './laptopClock.ts';
import type { Command, Press, RemoteItem, RemoteState, ToPhone } from './remote.ts';

const base = location.pathname.replace(/\/$/, '');

function useShow() {
  const [clockOf] = useState(() => new LaptopClock());
  const [show, setShow] = useState<{ title: string; items: RemoteItem[] } | null>(null);
  const [state, setState] = useState<RemoteState | null>(null);
  const [link, setLink] = useState<'on' | 'lost' | 'gone'>('lost');
  useEffect(() => {
    let events: EventSource;
    let heard = 0;
    let last = '';
    const connect = () => {
      events?.close();
      heard = Date.now();
      clockOf.forget();
      events = new EventSource(`${base}/events`);
      events.onmessage = ({ data }) => {
        const message: ToPhone = JSON.parse(data);
        heard = Date.now();
        if (message.type === 'reload') { location.reload(); return; }
        if (message.type === 'gone') { setLink('gone'); return; }
        setLink('on');
        if (message.type === 'show') { setShow(message); return; }
        clockOf.hear(message);
        const key = JSON.stringify({ ...message, position: 0, at: 0 });
        if (key !== last) { last = key; setState(message); }
      };
    };
    connect();
    // The phone may not notice a dead connection for minutes, so watch for silence.
    const timer = setInterval(() => {
      const quiet = Date.now() - heard;
      if (quiet > 2500) setLink((now) => (now === 'on' ? 'lost' : now));
      if (quiet > 5000) connect();
    }, 500);
    const back = () => { if (!document.hidden) connect(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); events.close(); };
  }, [clockOf]);
  return { clockOf, show, state, link };
}

export function RemoteScreen() {
  const { clockOf, show, state, link } = useShow();
  const [view, setView] = useState<'now' | 'parts' | 'set'>('now');
  const [missed, setMissed] = useState(false);
  useKeepAwake();
  useEffect(() => { if (missed) { const t = setTimeout(() => setMissed(false), 3000); return () => clearTimeout(t); } }, [missed]);

  const press = async (command: Command) => {
    setMissed(false);
    const body = JSON.stringify({ ...command, at: clockOf.now() } satisfies Press);
    const ok = await fetch(`${base}/press`, { method: 'POST', body, signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false);
    if (!ok) setMissed(true);
  };

  const item = state && show?.items[state.index];
  if (!item || link === 'gone') {
    return <main className="home"><h1>BackTrack remote</h1><p className="dim">{link === 'gone' ? 'The laptop isn\'t in a show. Play a set or a song there, and this will pick it up.' : 'Looking for the laptop…'}</p></main>;
  }
  const { index, mode, partNow } = state;
  const { items } = show;
  const playing = mode !== 'stopped';
  const off = link !== 'on';
  const parts = item.track?.sections ?? [];
  const from = parts[state.part];
  const note = off ? 'Lost the laptop. The show keeps playing.' : missed ? 'That didn\'t reach the laptop. Try again.' : state.error || (mode === 'paused' ? 'Something paused the sound' : '');
  const views = { now: 'Now', ...(parts.length > 1 && { parts: 'Parts' }), ...(items.length > 1 && { set: 'Set' }) };
  const shown = view in views ? view : 'now';
  return (
    <div className="show remote">
      <header className="show-top">
        <b>{item.title}</b>
        <span className="dim">{item.track ? <Time clockOf={clockOf} total={item.track.duration} left /> : ''}{!state.tv && (item.track ? ', TV off' : 'TV off')}</span>
      </header>
      <div className="show-main">
        {note && <p className="note" role="alert">{note}</p>}
        {shown === 'now' && item.track && <Playing key={index} track={item.track} player={clockOf} upNext={state.coming || 'end'} part={state.part} queued={state.queued} counting={mode === 'playing'} />}
        {shown === 'now' && !item.track && (
          <>
            <Rule>{item.kind}</Rule>
            <p className="huge"><Time clockOf={clockOf} total={item.seconds} left={item.seconds !== undefined} /></p>
            {item.notes && <p className="script">{item.notes}</p>}
          </>
        )}
        {shown === 'now' && !playing && <p className="dim">{state.coming ? `Then ${state.coming}` : 'Last one'}</p>}
        {shown === 'parts' && (
          <ol className="picks" aria-label="Parts">
            {parts.map((p, i) => <li key={p.id}><button className={i === partNow ? 'on' : ''} disabled={off} onClick={() => { press({ do: 'part', index, part: i }); setView('now'); }}>{p.name}</button></li>)}
          </ol>
        )}
        {shown === 'set' && (
          <ol className="picks" aria-label="Set">
            {items.map((it, i) => <li key={i}><Sure className={i === index ? 'on' : ''} ask={playing ? `Tap again to cut to ${it.title}` : ''} disabled={off || !it.ok || i === index} onPress={() => { press({ do: 'go', index: i }); setView('now'); }}>{it.title}{it.kind !== 'song' && ` (${it.kind})`}</Sure></li>)}
          </ol>
        )}
      </div>
      <nav className="transport" aria-label="Playback">
        {Object.keys(views).length > 1 && <div className="after levels">{Object.entries(views).map(([v, name]) => <button key={v} aria-pressed={v === shown} onClick={() => setView(v as typeof view)}>{name}</button>)}</div>}
        {items.length > 1 && <Sure label="Previous in the set" ask={playing ? 'Sure?' : ''} disabled={off || index === 0} onPress={() => press({ do: 'go', index: index - 1 })}>‹<small>Set</small></Sure>}
        <button aria-label="Previous part" disabled={off || parts.length < 2} onClick={() => press({ do: 'step', index, by: -1 })}>‹<small>Part</small></button>
        {mode === 'playing' || mode === 'loading'
          ? <Sure key="stop" className="primary go" ask="Sure?" disabled={off} onPress={() => press({ do: 'stop' })}>{mode === 'loading' ? 'Loading…' : 'Stop'}</Sure>
          : <button key="start" className="primary go" disabled={off || !item.ok} onClick={() => press({ do: 'start' })}>{mode === 'paused' ? 'Continue' : from && state.part > 0 ? `Start from ${from.name}` : 'Start'}</button>}
        <button aria-label="Next part" disabled={off || parts.length < 2} onClick={() => press({ do: 'step', index, by: 1 })}>›<small>Part</small></button>
        {items.length > 1 && <Sure label="Next in the set" ask={playing ? 'Sure?' : ''} disabled={off || index === items.length - 1} onPress={() => press({ do: 'go', index: index + 1 })}>›<small>Set</small></Sure>}
      </nav>
    </div>
  );
}

// Anything that would cut off the music takes two taps. With nothing to ask, it takes one.
function Sure({ children, ask, label, className = '', disabled, onPress }: { children: ReactNode; ask: string; label?: string; className?: string; disabled?: boolean; onPress: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => { if (asking) { const t = setTimeout(() => setAsking(false), 2500); return () => clearTimeout(t); } }, [asking]);
  const sure = asking && ask;
  return <button aria-label={sure ? undefined : label} className={`${className}${sure ? ' sure' : ''}`} disabled={disabled} onClick={() => { if (ask && !asking) { setAsking(true); return; } setAsking(false); onPress(); }}>{sure || children}</button>;
}

function Time({ clockOf, total = 0, left }: { clockOf: LaptopClock; total?: number; left?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const tick = () => { if (text.current) text.current.textContent = left ? `-${clock(Math.max(0, total - clockOf.position))}` : clock(clockOf.position); };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [clockOf, total, left]);
  return <span ref={text} />;
}
