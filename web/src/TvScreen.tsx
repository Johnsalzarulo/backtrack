// The window on the TV. It shows what the performer's window tells it to.
import { useEffect, useRef } from 'react';
import { useKeepAwake } from './Playing.tsx';
import { CHANNEL, KEYS, VERSION } from './show.ts';
import type { FromShow, FromTv } from './show.ts';
import { Stage } from './stage.ts';
import { fitTv, tvPicture } from './tvWindow.ts';

const isFull = () => Boolean(document.fullscreenElement) || matchMedia('(display-mode: fullscreen)').matches;
const fill = () => { document.documentElement.requestFullscreen?.().catch(() => {}); };

export function TvScreen() {
  const root = useRef<HTMLDivElement>(null);
  useKeepAwake();
  useEffect(() => {
    document.title = 'BackTrack TV';
    const stage = new Stage(root.current!);
    const channel = new BroadcastChannel(CHANNEL);
    const tell = (message: FromTv) => channel.postMessage(message);
    let state = { playing: false, position: 0, at: 0, card: false };
    channel.onmessage = ({ data }: MessageEvent<FromShow>) => { if (data.type === 'item') stage.set(data.item); else state = data; };
    const fit = () => {
      const { width, height, stretch } = fitTv(innerWidth, innerHeight, tvPicture().screen);
      Object.assign(root.current!.style, { width: `${width}px`, height: `${height}px`, transform: `scaleX(${stretch})` });
      stage.fit(tvPicture());
    };
    fit();
    addEventListener('resize', fit);
    addEventListener('storage', fit);
    tell({ type: 'hello' });
    const alive = setInterval(() => tell({ type: 'alive', shape: innerWidth / Math.max(1, innerHeight), full: isFull(), version: VERSION }), 1000);
    const bye = () => tell({ type: 'bye' });
    addEventListener('pagehide', bye);
    let frame = 0;
    const draw = () => {
      const age = Date.now() - state.at;
      frame = requestAnimationFrame(draw); // first, so one bad frame can't stop the rest
      stage.draw(state.playing && age < 3000, state.position + age / 1000, state.card && age < 3000);
    };
    draw();
    const key = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey && !e.altKey) fill(); if (!KEYS.includes(e.key)) return; e.preventDefault(); if (!e.repeat) tell({ type: 'key', key: e.key }); };
    document.addEventListener('keydown', key);
    return () => { cancelAnimationFrame(frame); clearInterval(alive); removeEventListener('pagehide', bye); removeEventListener('resize', fit); removeEventListener('storage', fit); channel.close(); stage.close(); document.removeEventListener('keydown', key); };
  }, []);
  return <div className="tv" onClick={fill}><div ref={root} /></div>;
}
