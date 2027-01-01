// What the show and a phone remote tell each other, and the show's end of it.
// Messages pass through a small program on the laptop: public/remote.mjs
import { keyOf, mediaNow } from './media.ts';
import type { Track } from './engine.ts';
import type { SetItem } from './model.ts';
import type { Show } from './show.ts';

export const HELPER = 'http://localhost:4747';

// Commands say exactly what should happen, so pressing a button twice can't undo it.
export type Command = { do: 'start' | 'stop' } | { do: 'go'; index: number } | { do: 'part'; index: number; part: number } | { do: 'step'; index: number; by: 1 | -1 };
export type Press = Command & { at: number }; // at is by the laptop's clock
export interface RemoteItem { title: string; kind: SetItem['kind']; ok: boolean; seconds?: number; notes?: string; track?: Track }
export interface RemoteState {
  type: 'state'; index: number; mode: 'stopped' | 'loading' | 'playing' | 'paused'; position: number; at: number;
  part: number; partNow: number; queued: number | null; coming: string; tv: boolean; error: string;
}
export type ToPhone = { type: 'show'; title: string; items: RemoteItem[] } | RemoteState | { type: 'gone' } | { type: 'reload' };
type ToShow = { type: 'links'; links: string[]; phones: number } | { type: 'press'; press: Press } | { type: 'replaced' };

export const LATE = 3000; // a press held up by bad wifi does nothing, rather than something by surprise

export const describe = (show: Show) => show.items.map(({ title, kind, stage, countdown, video, track }): RemoteItem => ({
  title, kind, ok: Boolean(stage), seconds: countdown?.seconds, notes: video?.notes, ...(kind === 'song' && track && { track: { ...track, events: [] } }),
}));

export function stateOf(show: Show): RemoteState {
  const { index, part, partNow, queued, position, playing, interrupted, live, tvOpen: tv } = show;
  const { have } = mediaNow();
  const coming = show.items.slice(index + 1).find((i) => i.stage && (!i.video || have.has(keyOf(i.video.file))))?.title ?? '';
  const quiet = navigator.userActivation?.hasBeenActive === false; // browsers stay silent until they're clicked
  return {
    type: 'state', index, part, partNow, queued, position, at: Date.now(), coming, tv,
    mode: !playing ? 'stopped' : interrupted ? 'paused' : live ? 'playing' : 'loading',
    error: show.error || (quiet ? 'Click anywhere in BackTrack on the laptop, so it can play sound' : ''),
  };
}

// Everything the phone's page loads, as listed in the built page.
async function pageFiles() {
  const html = await (await fetch('/remote.html')).text();
  const named = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css|png))"/g)].map((m) => m[1]);
  return [...new Set([...named, '/fonts/roboto-mono-300.woff2', '/fonts/roboto-mono-500.woff2']), '/remote.html'];
}

export class RemoteLink {
  state: 'looking' | 'on' | 'replaced' = 'looking';
  links: string[] = [];
  phones = 0;
  onChange = () => {};
  private events!: EventSource;
  private again = 0;
  private timer: number;
  private ready = false;
  private round = 0; // goes up with each connection
  private sending = false;
  private sent = { what: '', at: 0 };
  private show: Show;
  private title: string;

  constructor(show: Show, title: string) {
    this.show = show;
    this.title = title;
    this.connect();
    this.timer = window.setInterval(() => this.tell(), 100);
  }

  private connect() {
    this.events = new EventSource(`${HELPER}/host/events`);
    this.events.onopen = () => { this.change({ state: 'on' }); this.introduce(); };
    this.events.onerror = () => {
      this.ready = false;
      if (this.state !== 'replaced') this.change({ state: 'looking', links: [], phones: 0 });
      // It usually tries again by itself, but gives up if it was refused.
      if (this.events.readyState === EventSource.CLOSED) this.again = window.setTimeout(() => this.connect(), 2000);
    };
    this.events.onmessage = ({ data }) => {
      const message: ToShow = JSON.parse(data);
      if (message.type === 'links') this.change({ links: message.links, phones: message.phones });
      if (message.type === 'replaced') { this.close(); this.change({ state: 'replaced', links: [], phones: 0 }); } // another window took over
      if (message.type === 'press' && Date.now() - message.press.at < LATE) { this.show.obey(message.press); this.tell(); }
    };
  }

  private change(values: Partial<Pick<RemoteLink, 'state' | 'links' | 'phones'>>) { Object.assign(this, values); this.onChange(); }

  private async introduce() {
    const round = ++this.round;
    try {
      for (const path of await pageFiles()) {
        const response = await fetch(path);
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        await fetch(`${HELPER}/host/file${path}`, { method: 'PUT', body: await response.blob() });
      }
      await this.post({ type: 'show', title: this.title, items: describe(this.show) });
      if (round !== this.round) return;
      this.ready = true;
      this.sent = { what: '', at: 0 };
      this.tell();
    } catch (e) {
      console.warn('Phone remote:', e);
      setTimeout(() => { if (round === this.round && this.events.readyState === EventSource.OPEN) this.introduce(); }, 2000);
    }
  }

  private post(message: ToPhone) { return fetch(`${HELPER}/host/send`, { method: 'POST', body: JSON.stringify(message), signal: AbortSignal.timeout(3000) }); }

  // Sends news right away, and the time twice a second. One at a time, so they stay in order.
  private async tell() {
    if (!this.ready || this.sending) return;
    const state = stateOf(this.show);
    const what = JSON.stringify({ ...state, position: 0, at: 0 });
    if (what === this.sent.what && Date.now() - this.sent.at < 500) return;
    this.sending = true;
    this.sent = { what, at: Date.now() };
    await this.post(state).catch(() => { this.sent.what = ''; });
    this.sending = false;
  }

  close() { clearInterval(this.timer); clearTimeout(this.again); this.ready = false; this.events.close(); }
}
