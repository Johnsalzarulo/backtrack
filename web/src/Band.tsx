// What the band plays in one part. Start from something ready-made, then tap
// steps to change it.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Player } from './engine.ts';
import type { Line, Section, Song } from './model.ts';
import { DRUMS, READY, beatOf, lineOf, readyName, setLine, stepsOf, stepsOfLine, tapLine, tapStep } from './patterns.ts';
import type { Part } from './patterns.ts';
import { Choice, Levels } from './parts.tsx';
import { getLibrary } from './store.ts';

const NAMES = { kick: 'Kick', snare: 'Snare', hh: 'Hats', bass: 'Bass', pad: 'Pad' };
const SAY: Record<string, string> = { X: 'hit', x: 'soft hit', '.': 'off', R: 'root', 3: 'third', 5: 'fifth', 8: 'octave' };

interface Props { song: Song; section: Section; onChange: (tag: string, values: Partial<Section>) => void }

export function Band({ player, looping, ...props }: Props & { player: Player; looping: boolean }) {
  const step = useStep(player, looping);
  return (
    <>
      <Drums {...props} step={step} />
      <Melody {...props} step={step} part="bass"><p className="dim">R is the chord's root, 5 its fifth, and 8 the root an octave up. The bass follows your chords.</p></Melody>
      <Melody {...props} step={step} part="pad"><p className="dim">Each step plays the chord. Wide spreads it over three octaves.</p></Melody>
    </>
  );
}

function Drums({ song, section, step, onChange }: Props & { step: number }) {
  const { patterns } = getLibrary();
  const beat = beatOf(section, patterns);
  const rows = DRUMS.map((drum) => ({ name: drum, steps: stepsOf(beat[drum]) }));
  const others = song.sections.filter((s) => s.id !== section.id && s.drums);
  const pick = (value: string) => {
    const from = others.find((s) => `part ${s.id}` === value);
    if (from) onChange('drums', { pattern: from.pattern, drums: from.drums });
    else if (value !== 'own') onChange('drums', { pattern: value.slice(6), drums: undefined });
  };
  return (
    <>
      <Choice label="Drums" value={section.drums ? 'own' : `ready ${section.pattern}`} options={choices(patterns.map((p) => p.name), others, section.drums && 'Your own beat')} onChange={pick} />
      <Grid rows={rows} step={step} onTap={(drum, i) => onChange('drums', tapStep(section, patterns, drum as keyof typeof beat, i))} />
      <p className="dim">One bar, repeated. Tap a step for a hit, again for a soft hit, and again to clear it.</p>
      {rows.every(({ steps }) => steps.every((s) => s === '.')) && <p className="dim">No drums here, so nothing keeps time for you.</p>}
    </>
  );
}

function Melody({ song, section, step, part, onChange, children }: Props & { step: number; part: Part; children: ReactNode }) {
  const { patterns } = getLibrary();
  const line = lineOf(section, part);
  const name = readyName(part, line);
  const others = song.sections.filter((s) => s.id !== section.id && !readyName(part, lineOf(s, part)));
  const change = (next: Line) => onChange(part, setLine(part, next));
  const pick = (value: string) => {
    const from = others.find((s) => `part ${s.id}` === value);
    if (from) change(lineOf(from, part));
    else if (value !== 'own') change(READY[part][value.slice(6)]);
  };
  const steps = stepsOfLine(line, beatOf(section, patterns).kick);
  const playing = steps.some((s) => s !== '.');
  return (
    <>
      <Choice label={NAMES[part]} value={name ? `ready ${name}` : 'own'} options={choices(Object.keys(READY[part]), others, !name && 'Your own')} onChange={pick} />
      <Grid rows={[{ name: part, steps }]} step={step} onTap={(_, i) => onChange(part, tapLine(section, patterns, part, i))} />
      {playing && <Levels label="Notes" value={line.short ? 1 : 0} names={['Ring', 'Short']} onChange={(i) => change({ ...line, short: i === 1 })} />}
      {part === 'pad' && steps.some((s) => /x/i.test(s)) && <Levels label="Chord" value={line.wide ? 1 : 0} names={['Close', 'Wide']} onChange={(i) => change({ ...line, wide: i === 1 })} />}
      {children}
    </>
  );
}

const choices = (ready: string[], others: Section[], own: string | false | undefined): Record<string, string> => ({
  ...(own && { own }),
  ...Object.fromEntries(others.map((s) => [`part ${s.id}`, `Copy from ${s.name}`])),
  ...Object.fromEntries(ready.map((n) => [`ready ${n}`, n])),
});

function Grid({ rows, step, onTap }: { rows: { name: keyof typeof NAMES; steps: string[] }[]; step: number; onTap: (name: string, step: number) => void }) {
  return (
    <div className="steps">
      {[0, 8].map((from) => (
        <div key={from} className="half">
          {rows.map(({ name, steps }) => (
            <div key={name} className={`drum ${name}`} role="group" aria-label={`${NAMES[name]} steps`}>
              <span className="dim">{NAMES[name]}</span>
              {steps.slice(from, from + 8).map((hit, i) => (
                <button key={i} data-hit={hit} className={from + i === step ? 'at' : ''} aria-label={`${NAMES[name]} step ${from + i + 1}, ${SAY[hit]}`} onClick={() => onTap(name, from + i)}><i>{/[R358]/.test(hit) && hit}</i></button>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// Which of the bar's 16 steps is being heard.
function useStep(player: Player, looping: boolean) {
  const [step, setStep] = useState(-1);
  useEffect(() => {
    if (!looping) { setStep(-1); return; }
    let frame = 0;
    const look = () => {
      if (player.looping && player.running) setStep(Math.floor((player.position / player.track!.beat) * 4 + 1e-6) % 16);
      frame = requestAnimationFrame(look);
    };
    look();
    return () => cancelAnimationFrame(frame);
  }, [looping]);
  return step;
}
