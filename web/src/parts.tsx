// Small controls shared by the screens.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export const Rule = ({ children }: { children: ReactNode }) => <h2 className="rule">{children}</h2>;

export const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field"><span className="dim">{label}</span>{children}</div>
);

export const Meter = ({ value }: { value: number }) => <span className="meter"><i style={{ ['--v' as string]: value }} /></span>;

export function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <Row label={label}><input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" /></Row>;
}

export const Search = ({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) =>
  <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />;

// Every word typed has to be somewhere in the text. Curly and straight quotes count as the same.
export const hasWords = (text: string, typed: string) => {
  const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/[‘’]/g, "'");
  return plain(typed).split(/\s+/).every((word) => plain(text).includes(word));
};

export function Number({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const [typed, setTyped] = useState(String(value));
  useEffect(() => setTyped(String(value)), [value]);
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  const finish = () => { const v = parseInt(typed, 10); if (v) set(v); setTyped(String(v ? Math.min(max, Math.max(min, v)) : value)); };
  return (
    <Row label={label}>
      <span className="stepper">
        <button onClick={() => set(value - 1)} disabled={value <= min} aria-label={`${label} down`}>−</button>
        <input aria-label={label} inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={finish} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        {unit && <span className="dim">{unit}</span>}
        <button onClick={() => set(value + 1)} disabled={value >= max} aria-label={`${label} up`}>+</button>
      </span>
    </Row>
  );
}

export function Choice({ label, value, options, onChange }: { label: string; value: string; options: string[] | Record<string, string>; onChange: (v: string) => void }) { // a record gives each value a readable name
  return (
    <Row label={label}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {(Array.isArray(options) ? options.map((o) => [o, o]) : Object.entries(options)).map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </Row>
  );
}

// Off to full, for pads and bass.
export function Levels({ label, value, names, onChange }: { label: string; value: number; names: string[]; onChange: (v: number) => void }) {
  return (
    <Row label={label}>
      <span className="levels" role="group" aria-label={label}>
        {names.map((n, i) => <button key={n} aria-pressed={i === value} onClick={() => onChange(i)}>{n}</button>)}
      </span>
    </Row>
  );
}

// Asks once more before doing something that's a nuisance to undo.
export function Confirm({ children, ask, onConfirm }: { children: ReactNode; ask: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => { if (asking) { const t = setTimeout(() => setAsking(false), 4000); return () => clearTimeout(t); } }, [asking]);
  return <button className={asking ? 'warn' : ''} onClick={() => (asking ? onConfirm() : setAsking(true))}>{asking ? ask : children}</button>;
}

// Links between the screens of one song or section.
export const Tabs = ({ label, base, now, names }: { label: string; base: string; now: string; names: Record<string, string> }) => (
  <nav className="levels" aria-label={label}>
    {Object.entries(names).map(([tab, name]) => <a key={tab} className="button" aria-current={tab === now ? 'page' : undefined} href={tab ? `${base}/${tab}` : base}>{name}</a>)}
  </nav>
);
