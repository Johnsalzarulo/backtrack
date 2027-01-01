import type { RemoteState } from './remote.ts';

// The laptop's clock, and where its song is right now. The two clocks differ, and every message
// takes some time to arrive, so the quickest recent one is the best guide.
export class LaptopClock {
  private gaps: number[] = [];
  private state: RemoteState | null = null;
  hear(state: RemoteState, now = Date.now()) { this.state = state; this.gaps = [...this.gaps, now - state.at].slice(-40); }
  forget() { this.gaps = []; }
  now(now = Date.now()) { return now - (this.gaps.length ? Math.min(...this.gaps) : 0); }
  get position() { return this.at(); }
  at(now = Date.now()) {
    const { state } = this;
    return !state ? 0 : state.mode === 'playing' ? state.position + Math.max(0, this.now(now) - state.at) / 1000 : state.position;
  }
}
