// Every image and video, on this device or shared from another.
import { useState } from 'react';
import { AddMedia, FileView } from './Look.tsx';
import { deleteMedia, fetchMedia, keyOf, shareAgain, shareMedia, sizeText, songMedia, useMedia, useSharing } from './media.ts';
import { Confirm, Rule } from './parts.tsx';
import { useKeepAwake } from './Playing.tsx';
import { videoOf } from './show.ts';
import { getLibrary, useStore } from './store.ts';

export function MediaScreen() {
  const { songs, sets } = useStore();
  const have = useMedia();
  const { state, files, sending, getting, error } = useSharing();
  const [open, setOpen] = useState('');
  const [problem, setProblem] = useState('');
  useKeepAwake(); // a phone stops uploading when it sleeps
  const all = [...new Set([...have.keys(), ...files?.keys() ?? []])].sort((a, b) => a.localeCompare(b));
  const away = all.filter((n) => !have.has(n));
  const usedIn = (name: string) => [
    ...songs.filter((s) => songMedia(s).some((n) => keyOf(n) === name)),
    ...sets.filter((s) => s.items.some((i) => i.kind === 'video' && keyOf(videoOf(i, getLibrary().videos)?.file ?? '') === name)),
  ].map((d) => d.title);
  const status = (name: string) => {
    if (sending?.name === name) return `uploading, ${sending.percent}%`;
    if (!have.has(name)) return 'shared, not on this device yet';
    if (!files) return 'on this device';
    if (!files.has(name)) return 'only on this device';
    return files.get(name) === have.get(name) ? '' : 'another device has a different file with this name';
  };
  const sharing = sending ? `Uploading ${sending.left} ${sending.left === 1 ? 'file' : 'files'}. Keep this open until it's done.`
    : getting ? `Downloading ${getting.left} ${getting.left === 1 ? 'file' : 'files'}, ${getting.percent}%.`
    : { checking: 'Checking for shared files…', off: 'Not set up, so files stay on this device.', login: 'Log in on the Songs page to share these with your other devices.', offline: 'No internet. Files will be shared later.', failed: `Sharing stopped: ${error}.`, on: 'Shared with every device you log in on.' }[state];
  return (
    <section className="card">
      <Rule>Images and videos</Rule>
      <p className="dim" role="status">{sharing}</p>
      {state === 'failed' && !sending && <button onClick={shareMedia}>Try now</button>}
      <AddMedia label="Add images or videos" />
      {matchMedia('(pointer: fine)').matches && <AddMedia folder />}
      {away.length > 0 && !getting && <button onClick={() => fetchMedia(away)}>Put all on this device ({sizeText(away.reduce((n, f) => n + files!.get(f)!, 0))})</button>}
      {problem && <p className="warn" role="alert">{problem}</p>}
      <ol className="list">
        {all.map((name) => (
          <li key={name} className={open === name ? 'file-open' : ''}>
            <button className="file-row" aria-expanded={open === name} onClick={() => { setProblem(''); setOpen(open === name ? '' : name); }}>
              <b>{name}</b><span className="dim">{sizeText(have.get(name) ?? files?.get(name) ?? 0)}</span>{status(name) && <span className="wide dim">{status(name)}</span>}
            </button>
            {open === name && (
              <div className="panel">
                <FileView name={name} />
                <p className="dim">{usedIn(name).length ? `Used in ${usedIn(name).join(', ')}.` : 'Not used yet.'}</p>
                {state === 'on' && !files!.has(name) && !sending && <button onClick={() => shareAgain(name)}>Share it</button>}
                <Confirm ask={files?.has(name) ? 'Tap again to delete everywhere' : 'Tap again to delete'} onConfirm={() => deleteMedia(name).then(() => setOpen(''), (e) => setProblem(`Couldn't delete it: ${e.message}`))}>Delete</Confirm>
              </div>
            )}
          </li>
        ))}
      </ol>
      {!all.length && <p className="dim">Nothing here yet.</p>}
    </section>
  );
}
