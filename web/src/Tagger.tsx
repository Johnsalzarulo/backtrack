// Putting tags on images and videos, and asking for them when files are added.
import { useState } from 'react';
import { keyOf, plainName } from './media.ts';
import { tagsIn } from './model.ts';
import { setTags, useStore } from './store.ts';
import { Thumb } from './thumbs.tsx';

// The tags these files share. Tap one to take it off, or type to add more.
// Names are in lowercase, as the tags are kept.
export function Tagger({ names, onDone }: { names: string[]; onDone?: () => void }) {
  const { tags } = useStore();
  const [typed, setTyped] = useState('');
  const own = (tags[names[0]] ?? []).filter((t) => names.every((n) => tags[n]?.includes(t)));
  const others = [...new Set(Object.values(tags).flat())].filter((t) => !own.includes(t)).sort();
  const add = (more: string[]) => setTags(names, (now) => [...now, ...more]);
  const save = () => {
    const more = tagsIn(typed);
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
      {onDone && <button onClick={() => { save(); onDone(); }}>{typed.trim() || names.some((n) => tags[n]) ? 'Done' : 'Skip'}</button>}
    </>
  );
}

// Asks about files that were just added. Tags go on all of them, or only the ones tapped.
export function AskTags({ added, onDone }: { added: string[]; onDone: () => void }) {
  const { tags } = useStore();
  const [picked, setPicked] = useState<string[]>([]);
  const names = [...new Set(added.map(keyOf))];
  const several = names.length > 1;
  const tile = (name: string) => <><Thumb name={name} /><span className="name">{plainName(name)}{tags[name] && <> {tags[name].map((t) => `#${t}`).join(' ')}</>}</span></>;
  return (
    <div className="ask-tags" role="group" aria-label="Tag the new files">
      <p>{several ? `What are these ${names.length}? Tag them so they're easy to find.` : "What is this? Tag it so it's easy to find."}</p>
      <div className="tiles">
        {names.map((name) => (several
          ? <button key={name} aria-pressed={picked.includes(name)} onClick={() => setPicked(picked.includes(name) ? picked.filter((n) => n !== name) : [...picked, name])}>{tile(name)}</button>
          : <div key={name}>{tile(name)}</div>))}
      </div>
      {several && <p className="dim" role="status">{picked.length ? `Tagging the ${picked.length} you tapped.` : 'Tagging all of them. Tap some to tag only those.'}</p>}
      <Tagger names={picked.length ? picked : names} onDone={onDone} />
    </div>
  );
}
