// Connects a phone to the show on this computer, over the local network. Run it with
// `node remote.mjs`. The show keeps playing if this stops, or if the phone goes away.
//
// The show (a page in this computer's browser) connects to /host and hands over the phone's
// page, so this file never has to match the app's version. Phones need the code in the link.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.PORT ?? 4747);
const SITE = process.env.SITE ?? 'https://backtrack-alpha.vercel.app';

// The code is kept, so a phone that saved the page can use it again next time.
const CODE_FILE = join(homedir(), '.backtrack-remote');
let code = '';
try { code = readFileSync(CODE_FILE, 'utf8').trim(); } catch { /* first time */ }
if (!/^[a-z0-9]{8,}$/.test(code)) {
  code = [...randomBytes(8)].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
  try { writeFileSync(CODE_FILE, code, { mode: 0o600 }); } catch { console.log("Couldn't save the code, so the phone's link will change next time."); }
}

const files = new Map(); // the phone's page, from the show
const phones = new Set();
let host = null; // the show
let item = ''; // the last messages, for phones that arrive later
let state = '';

const say = (to, text) => to.write(`data: ${text}\n\n`);
const sayAll = (text) => { for (const phone of phones) say(phone, text); };
const links = () => JSON.stringify({
  type: 'links', phones: phones.size,
  links: Object.values(networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map((a) => `http://${a.address}:${PORT}/${code}`),
});
let told = '';
const tellHost = () => { const now = links(); if (host && now !== told) say(host, (told = now)); };

// A connection that stays open and only sends.
function stream(req, res, onClose) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  res.write('retry: 1000\n\n');
  req.socket.setNoDelay(true);
  const beat = setInterval(() => res.write(': \n\n'), 5000);
  res.on('close', () => { clearInterval(beat); onClose(); });
}
async function read(req, most) {
  const parts = [];
  let size = 0;
  for await (const part of req) { size += part.length; if (size > most) throw new Error('too big'); parts.push(part); }
  return Buffer.concat(parts);
}
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png' };
const WAITING = '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2"><title>BackTrack</title><body style="background:#000;color:#f7b93e;font:18px/1.5 ui-monospace,monospace;padding:24px">Waiting for the show. On the laptop, play a set or a song and choose Phone remote.';

// Only the app itself, in a browser on this computer, can be the show.
const ownSite = (origin = '') => origin === SITE || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const isLocal = (address = '') => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);

async function answer(req, res) {
  const end = (status, body = '', type = 'text/plain') => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;

  if (path.startsWith('/host/')) {
    const { origin } = req.headers;
    if (!isLocal(req.socket.remoteAddress) || !ownSite(origin)) return end(403);
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'origin');
    if (req.method === 'OPTIONS') {
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT');
      res.setHeader('access-control-allow-headers', 'content-type');
      res.setHeader('access-control-allow-private-network', 'true');
      return end(204);
    }
    if (path === '/host/events') {
      if (host) { say(host, '{"type":"replaced"}'); host.end(); }
      host = res;
      told = item = state = '';
      stream(req, res, () => {
        if (host !== res) return;
        host = null;
        item = state = '';
        sayAll('{"type":"gone"}');
      });
      return tellHost();
    }
    if (path === '/host/send' && req.method === 'POST') {
      const message = JSON.parse(await read(req, 20e6));
      const text = JSON.stringify(message); // on one line
      if (message.type === 'show') { item = text; sayAll(text); }
      else { state = text; for (const phone of phones) if (!phone.writableNeedDrain) say(phone, text); } // never queue up old news for a slow phone
      return end(204);
    }
    if (path.startsWith('/host/file/') && req.method === 'PUT') {
      const name = path.slice('/host/file'.length);
      const body = await read(req, 20e6);
      const before = files.get(name);
      files.set(name, body);
      if (name === '/remote.html' && before && !before.equals(body)) sayAll('{"type":"reload"}'); // it comes last
      return end(204);
    }
    return end(404);
  }

  if (path === `/${code}`) { const page = files.get('/remote.html'); return end(200, page ?? WAITING, TYPES.html); }
  if (path === `/${code}/events`) {
    stream(req, res, () => { phones.delete(res); tellHost(); });
    phones.add(res);
    if (item) say(res, item);
    if (state) say(res, state);
    if (!host) say(res, '{"type":"gone"}');
    return tellHost();
  }
  if (path === `/${code}/press` && req.method === 'POST') {
    const text = JSON.stringify({ type: 'press', press: JSON.parse(await read(req, 1000)) });
    if (!host) return end(503);
    say(host, text);
    return end(204);
  }
  const file = req.method === 'GET' && path !== '/remote.html' && files.get(path);
  return file ? end(200, file, TYPES[path.split('.').pop()] ?? 'application/octet-stream') : end(404);
}

const server = createServer((req, res) => { answer(req, res).catch((e) => { if (!res.headersSent) res.writeHead(400); res.end(e.message); }); });
server.on('error', (e) => { console.log(e.code === 'EADDRINUSE' ? 'The phone remote is already running in another window.' : e.message); process.exit(1); });
server.listen(PORT, () => {
  console.log(`The phone remote is running. Leave this window open.\n\nOn this computer, play a set and choose "Phone remote" to get a code to scan.\nThe phone has to be on the same network, or this computer on the phone's hotspot.\n\n${JSON.parse(links()).links.join('\n')}`);
});
setInterval(tellHost, 3000); // the address changes when the network does
