// The drum beat for one part: start from a ready-made one, then tap steps to change it.
import { useEffect, useState } from 'react';
import type { Player } from './engine.ts';
import { DRUMS, beatOf, stepsOf, tapStep } from './model.ts';
import type { Section, Song } from './model.ts';
import { Choice } from './parts.tsx';
import { getLibrary } from './store.ts';

const NAMES = { kick: 'Kick', snare: 'Snare', hh: 'Hats' };
const HIT: Record<string, string> = { X: 'hit', x: 'soft hit', '.': 'off' };

export function Drums({ song, section, player, looping, onChange }: { song: Song; section: Section; player: Player; looping: boolean; onChange: (values: Pick<Section, 'pattern' | 'drums'>) => void }) {
  const { patterns } = getLibrary();
  const step = useStep(player, looping);
  const beat = beatOf(section, patterns);
  const grid = DRUMS.map((drum) => ({ drum, steps: stepsOf(beat[drum]) }));
  const others = song.sections.filter((s) => s.id !== section.id && s.drums);
  const options = {
    ...(section.drums && { own: 'Your own beat' }),
    ...Object.fromEntries(others.map((s) => [`part ${s.id}`, `Copy from ${s.name}`])),
    ...Object.fromEntries(patterns.map((p) => [`ready ${p.name}`, p.name])),
  };
  const pick = (value: string) => {
    const from = others.find((s) => `part ${s.id}` === value);
    if (from) onChange({ pattern: from.pattern, drums: from.drums });
    else if (value !== 'own') onChange({ pattern: value.slice(6), drums: undefined });
  };
  return (
    <>
      <Choice label="Drums" value={section.drums ? 'own' : `ready ${section.pattern}`} options={options} onChange={pick} />
      <div className="steps">
        {[0, 8].map((from) => (
          <div key={from} className="half">
            {grid.map(({ drum, steps }) => (
              <div key={drum} className={`drum ${drum}`} role="group" aria-label={NAMES[drum]}>
                <span className="dim">{NAMES[drum]}</span>
                {steps.slice(from, from + 8).map((hit, i) => (
                  <button key={i} data-hit={hit} className={from + i === step ? 'now' : ''} aria-label={`${NAMES[drum]} step ${from + i + 1}, ${HIT[hit]}`}
                    onClick={() => onChange(tapStep(section, patterns, drum, from + i))}><i /></button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      <p className="dim">One bar, repeated. Tap a step for a hit, again for a soft hit, and again to clear it.</p>
      {grid.every(({ steps }) => steps.every((s) => s === '.')) && <p className="dim">No drums here, so nothing keeps time for you.</p>}
    </>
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
