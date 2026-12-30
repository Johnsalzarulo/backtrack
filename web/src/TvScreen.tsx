// The window on the TV. It shows what the performer's window tells it to.
import { useEffect, useRef } from 'react';
import { useKeepAwake } from './Playing.tsx';
import { CHANNEL, KEYS } from './show.ts';
import type { FromShow, FromTv } from './show.ts';
import { Stage } from './stage.ts';

export function TvScreen() {
  const root = useRef<HTMLDivElement>(null);
  useKeepAwake();
  useEffect(() => {
    document.title = 'BackTrack TV';
    const stage = new Stage(root.current!);
    const channel = new BroadcastChannel(CHANNEL);
    const tell = (message: FromTv) => channel.postMessage(message);
    let state = { playing: false, position: 0, at: 0 };
    channel.onmessage = ({ data }: MessageEvent<FromShow>) => { if (data.type === 'item') stage.set(data.item); else state = data; };
    tell({ type: 'hello' });
    const alive = setInterval(() => tell({ type: 'alive', shape: innerWidth / Math.max(1, innerHeight) }), 1000);
    let frame = 0;
    const draw = () => {
      const age = Date.now() - state.at;
      stage.draw(state.playing && age < 3000, state.position + age / 1000);
      frame = requestAnimationFrame(draw);
    };
    draw();
    const key = (e: KeyboardEvent) => { if (!KEYS.includes(e.key)) return; e.preventDefault(); if (!e.repeat) tell({ type: 'key', key: e.key }); };
    document.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(frame); clearInterval(alive); channel.close(); stage.close(); document.removeEventListener('keydown', key); };
  }, []);
  return <div ref={root} className="tv" onClick={() => document.documentElement.requestFullscreen?.()} />; // a click fills the screen
}
