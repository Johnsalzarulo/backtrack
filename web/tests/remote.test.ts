import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { LaptopClock } from '../src/laptopClock.ts';
import { qr } from '../src/qr.ts';
import type { RemoteState } from '../src/remote.ts';

const PORT = 4791;
const URL_ = `http://127.0.0.1:${PORT}`;
const origin = 'http://localhost:5173';
const home = mkdtempSync(join(tmpdir(), 'remote-'));
let helper: ChildProcess;
let code = '';

beforeAll(async () => {
  helper = spawn(process.execPath, [join(import.meta.dirname, '../public/remote.mjs')], { env: { ...process.env, PORT: String(PORT), HOME: home } });
  await new Promise((ok) => helper.stdout!.once('data', ok));
  code = readFileSync(join(home, '.backtrack-remote'), 'utf8');
});
afterAll(() => { helper.kill(); });

// Reads messages one at a time from a connection that stays open.
async function listen(path: string, headers: Record<string, string> = {}) {
  const stop = new AbortController();
  const response = await fetch(URL_ + path, { headers, signal: stop.signal });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  const next = async (type: string) => {
    for (;;) {
      for (let end; (end = text.indexOf('\n\n')) >= 0;) {
        const line = text.slice(0, end);
        text = text.slice(end + 2);
        const message = line.startsWith('data: ') && JSON.parse(line.slice(6));
        if (message && message.type === type) return message;
      }
      text += (await reader.read()).value ?? '';
    }
  };
  return { next, close: () => stop.abort() };
}
const send = (message: object) => fetch(`${URL_}/host/send`, { method: 'POST', headers: { origin }, body: JSON.stringify(message) });

test('only the app can be the show, and only the code lets a phone in', async () => {
  expect((await fetch(`${URL_}/host/events`, { headers: { origin: 'https://example.com' } })).status).toBe(403);
  expect((await fetch(`${URL_}/host/send`, { method: 'POST', body: '{}' })).status).toBe(403);
  expect((await fetch(`${URL_}/wrong/events`)).status).toBe(404);
  expect((await fetch(`${URL_}/wrong/press`, { method: 'POST', body: '{}' })).status).toBe(404);
  expect(await (await fetch(`${URL_}/${code}`)).text()).toContain('Waiting for the show');
});

test('a press reaches the show, and a phone that arrives late catches up', async () => {
  expect((await fetch(`${URL_}/${code}/press`, { method: 'POST', body: '{"do":"stop"}' })).status).toBe(503); // no show yet
  const show = await listen('/host/events', { origin });
  await send({ type: 'show', title: 'Set\nwith a line break', items: [] });
  await send({ type: 'state', index: 2 });
  const phone = await listen(`/${code}/events`);
  expect((await phone.next('show')).title).toBe('Set\nwith a line break');
  expect((await phone.next('state')).index).toBe(2);
  await fetch(`${URL_}/${code}/press`, { method: 'POST', body: '{"do":"go","index":3}' });
  expect((await show.next('press')).press).toEqual({ do: 'go', index: 3 });
  show.close();
  await phone.next('gone');
  phone.close();
});

test('the phone follows the laptop even when their clocks disagree and wifi stalls', () => {
  const phone = new LaptopClock();
  const fast = 90_000; // the phone's clock is this far ahead
  const state = (at: number, position: number) => ({ type: 'state', mode: 'playing', at, position }) as RemoteState;
  phone.hear(state(1000, 10), 1000 + fast + 20);
  phone.hear(state(1500, 10.5), 1500 + fast + 900); // held up
  expect(phone.at(2400 + fast)).toBeCloseTo(11.4, 1);
  expect(Math.abs(phone.now(5000 + fast) - 5000)).toBeLessThan(50);
});

test('the code to scan is well formed', () => {
  const code = qr('http://192.168.100.100:4747/abcd2345');
  expect(code).toHaveLength(29);
  expect(code.flat().every((v) => typeof v === 'boolean')).toBe(true);
  expect(() => qr('x'.repeat(54))).toThrow();
});
