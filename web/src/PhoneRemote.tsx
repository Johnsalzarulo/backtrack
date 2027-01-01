// On the laptop: connects a phone to control the show.
import { useEffect, useReducer, useState } from 'react';
import { qr } from './qr.ts';
import { RemoteLink } from './remote.ts';
import type { Show } from './show.ts';

const ON = 'phoneRemote'; // once used, it connects by itself in later shows

export function PhoneRemote({ show, title }: { show: Show; title: string }) {
  const [on, setOn] = useState(() => localStorage.getItem(ON) === '1');
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<RemoteLink | null>(null);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [firstTitle] = useState(title);
  useEffect(() => {
    if (!on) return;
    const made = new RemoteLink(show, firstTitle);
    made.onChange = refresh;
    setLink(made);
    return () => { made.onChange = () => {}; made.close(); setLink(null); };
  }, [show, on, firstTitle]);
  const turn = (to: boolean) => { localStorage.setItem(ON, to ? '1' : '0'); setOn(to); };
  const said = !on ? '' : link?.phones ? ': connected' : link?.state === 'on' ? ': waiting' : ': off';
  return (
    <div className="tv-settings">
      <button aria-expanded={open} onClick={() => { if (!open && !on) turn(true); setOpen(!open); }}>{open ? 'Close phone remote' : `Phone remote${said}`}</button>
      {open && link?.state === 'on' && (link.links.length
        ? <><Code text={link.links[0]} /><p className="dim">{link.phones ? `${link.phones} connected. ` : ''}Scan it with a phone on the same network. Or type {link.links.join(' or ')}</p></>
        : <p className="dim">This laptop isn't on a network. Join the router, or the phone's hotspot.</p>)}
      {open && link?.state === 'replaced' && <p className="dim">Another BackTrack window is using the remote now. Close that one, then turn this off and on.</p>}
      {open && link?.state === 'looking' && (
        <>
          <p className="dim">The remote's helper isn't running on this laptop. Open Terminal and run this:</p>
          <p className="typed">node ~/backtrack-remote.mjs</p>
          <p className="dim">The first time, get it with this. It needs Node, from nodejs.org.</p>
          <p className="typed">curl -fo ~/backtrack-remote.mjs {location.origin}/remote.mjs</p>
          <p className="dim">If it's already running, use Chrome, and choose Allow when it asks about this device or your network. If you blocked it before, change that from the icon beside the address.</p>
        </>
      )}
      {open && <button onClick={() => { turn(false); setOpen(false); }}>Turn off</button>}
    </div>
  );
}

function Code({ text }: { text: string }) {
  const rows = qr(text);
  const size = rows.length + 8; // it needs a light border
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Code for ${text}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={rows.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('')} fill="#000" />
    </svg>
  );
}
