// Every image and video, on this device or shared from another.
import { useState } from 'react';
import { AddMedia } from './AddMedia.tsx';
import { FileView } from './Look.tsx';
import { useFinder, usersOf } from './Picker.tsx';
import { Thumb } from './thumbs.tsx';
import { deleteMedia, fetchMedia, shareAgain, shareMedia, sizeText, useMedia, useSharing } from './media.ts';
import { Confirm, Rule } from './parts.tsx';
import { useKeepAwake } from './Playing.tsx';
import { setTags, useStore } from './store.ts';

export function MediaScreen() {
  const { songs, sets, tags } = useStore();
  const have = useMedia();
  const { state, files, sending, getting, error } = useSharing();
  const [open, setOpen] = useState('');
  const [picked, setPicked] = useState<string[] | null>(null); // files chosen for tagging together
  const [problem, setProblem] = useState('');
  useKeepAwake(); // a phone stops uploading when it sleeps
  const all = [...new Set([...have.keys(), ...files?.keys() ?? []])].sort((a, b) => a.localeCompare(b));
  const away = all.filter((n) => !have.has(n));
  const usedIn = (name: string) => usersOf(name, songs, sets).map((d) => d.title);
  const { shown, controls } = useFinder(all, (n) => usersOf(n, songs, sets).length > 0, true);
  // Files being tagged stay in view even once the filter no longer fits them.
  const rows = all.filter((n) => shown.includes(n) || n === open || picked?.includes(n));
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
      {away.length > 0 && !getting && <button onClick={() => fetchMedia(away)}>Put all on this device ({sizeText(away.reduce((n, f) => n + files!.get(f)!, 0))})</button>}
      {problem && <p className="warn" role="alert">{problem}</p>}
      {all.length > 0 && controls}
      {all.length > 1 && <button aria-pressed={picked !== null} onClick={() => { setOpen(''); setPicked(picked ? null : []); }}>{picked ? 'Done tagging' : 'Tag several'}</button>}
      {picked && (
        <div className="tag-bar">
          <p className="dim">{picked.length ? `${picked.length} chosen.` : 'Tap the ones that belong together.'}</p>
          {picked.length > 0 && <Tagger names={picked} />}
          {picked.length > 0 && <button onClick={() => setPicked([])}>Choose others</button>}
        </div>
      )}
      <ol className="list">
        {rows.map((name) => (
          <li key={name} className={open === name ? 'file-open' : ''}>
            <button className="file-row" aria-expanded={picked ? undefined : open === name} aria-pressed={picked ? picked.includes(name) : undefined}
              onClick={() => { setProblem(''); if (picked) setPicked(picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name]); else setOpen(open === name ? '' : name); }}>
              <Thumb name={name} />
              <b>{name}</b><span className="dim">{sizeText(have.get(name) ?? files?.get(name) ?? 0)}</span>{tags[name] && <span className="wide">{tags[name].map((t) => `#${t}`).join(' ')}</span>}{status(name) && <span className="wide dim">{status(name)}</span>}
            </button>
            {open === name && (
              <div className="panel">
                <FileView name={name} />
                <Tagger names={[name]} />
                <p className="dim">{usedIn(name).length ? `Used in ${usedIn(name).join(', ')}.` : 'Not used yet.'}</p>
                {state === 'on' && !files!.has(name) && !sending && <button onClick={() => shareAgain(name)}>Share it</button>}
                <Confirm ask={files?.has(name) ? 'Tap again to delete everywhere' : 'Tap again to delete'} onConfirm={() => deleteMedia(name).then(() => { setOpen(''); if (tags[name]) setTags([name], () => []); }, (e) => setProblem(`Couldn't delete it: ${e.message}`))}>Delete</Confirm>
              </div>
            )}
          </li>
        ))}
      </ol>
      {!all.length && <p className="dim">Nothing here yet.</p>}
    </section>
  );
}

// The tags these files share. Tap one to take it off, or type to add more.
function Tagger({ names }: { names: string[] }) {
  const { tags } = useStore();
  const [typed, setTyped] = useState('');
  const own = (tags[names[0]] ?? []).filter((t) => names.every((n) => tags[n]?.includes(t)));
  const others = [...new Set(Object.values(tags).flat())].filter((t) => !own.includes(t)).sort();
  const add = (more: string[]) => setTags(names, (now) => [...now, ...more]);
  const save = () => {
    const more = typed.toLowerCase().split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
    if (more.length) add(more);
    setTyped('');
  };
  return (
    <>
      <div className="tags">
        {own.map((t) => <button key={t} aria-pressed="true" aria-label={`Remove tag ${t}`} onClick={() => setTags(names, (now) => now.filter((x) => x !== t))}>{t} ×</button>)}
        {others.map((t) => <button key={t} aria-label={`Add tag ${t}`} onClick={() => add([t])}>+ {t}</button>)}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input aria-label="New tag" placeholder="New tag, such as sad" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" enterKeyHint="done" />
        <button disabled={!typed.trim()}>Add</button>
      </form>
    </>
  );
}
