import { useEffect, useState, type ReactNode } from 'react';
import { useStore, type Recipe } from '../state/store';
import type { ScoreDelta } from '../engine/evaluate';
import type { StadiumDesign } from '../engine/types';

export function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section className="section">
      <h3>{title}</h3>
      {hint && <p className="hint">{hint}</p>}
      {children}
    </section>
  );
}

interface StepperProps {
  label: string;
  /** Unique history label so slider drags coalesce into one undo step. */
  id: string;
  value: number;
  step: number;
  min: number;
  max: number;
  unit?: string;
  format?: (v: number) => string;
  apply: (d: StadiumDesign, v: number) => void;
  help?: string;
}

/** − value + with a slider. Hovering − or + previews the score change; buttons disable at a snap limit. */
export function Stepper({ label, id, value, step, min, max, unit = '', format, apply, help }: StepperProps) {
  const update = useStore((s) => s.update);
  const setPreview = useStore((s) => s.setPreview);
  const canApply = useStore((s) => s.canApply);
  useStore((s) => s.design); // re-render on design change so enablement stays fresh
  const recipe = (v: number): Recipe => (d) => apply(d, round(v));
  const down = recipe(value - step);
  const up = recipe(value + step);
  const canDown = canApply(down);
  const canUp = canApply(up);
  const shown = format ? format(value) : `${round(value)}${unit}`;
  return (
    <div className="stepper" title={help}>
      <div className="stepper-head">
        <span className="stepper-label">{label}</span>
        <span className="stepper-value">{shown}</span>
      </div>
      <div className="stepper-row">
        <button
          className="step-btn" aria-label={`Decrease ${label}`} disabled={!canDown}
          onPointerEnter={() => setPreview(`${label} −`, down)} onPointerLeave={() => setPreview(null)}
          onClick={() => update(id, down)}
        >−</button>
        <input
          type="range" aria-label={label} min={min} max={max} step={step} value={value}
          onChange={(e) => update(id, recipe(Number(e.target.value)))}
        />
        <button
          className="step-btn" aria-label={`Increase ${label}`} disabled={!canUp}
          onPointerEnter={() => setPreview(`${label} +`, up)} onPointerLeave={() => setPreview(null)}
          onClick={() => update(id, up)}
        >+</button>
      </div>
    </div>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;

export interface ChipOption<T> { value: T; label: string; disabled?: boolean; title?: string }

export function Chips<T extends string | number | boolean>({ label, id, value, options, apply }: {
  label?: string; id: string; value: T; options: ChipOption<T>[]; apply: (d: StadiumDesign, v: T) => void;
}) {
  const update = useStore((s) => s.update);
  const setPreview = useStore((s) => s.setPreview);
  return (
    <div className="chips-wrap">
      {label && <div className="stepper-label">{label}</div>}
      <div className="chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={o.value === value}
            className={`chip ${o.value === value ? 'on' : ''}`}
            disabled={o.disabled}
            title={o.title}
            onPointerEnter={() => o.value !== value && setPreview(o.label, (d) => apply(d, o.value))}
            onPointerLeave={() => setPreview(null)}
            onClick={() => update(`${id}:${String(o.value)}`, (d) => apply(d, o.value))}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function fmtMoney(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `$${Math.round(v / 1e6)}M`;
  if (a >= 1e3) return `$${Math.round(v / 1e3)}K`;
  return `$${Math.round(v)}`;
}

/** "+4 Sightlines, −2 Comfort, −$12M" (cost shown as money spent). */
export function deltaParts(d: ScoreDelta): { text: string; good: boolean }[] {
  const parts: { text: string; good: boolean }[] = [];
  const pill = (v: number, name: string) => {
    const r = Math.round(v);
    if (r !== 0) parts.push({ text: `${r > 0 ? '+' : '−'}${Math.abs(r)} ${name}`, good: r > 0 });
  };
  pill(d.sightlines, 'Sightlines');
  pill(d.comfort, 'Comfort');
  pill(d.design, 'Design');
  pill(d.entertainment, 'Entertainment');
  if (Math.abs(d.capacity) >= 50) parts.push({ text: `${d.capacity > 0 ? '+' : '−'}${Math.abs(Math.round(d.capacity)).toLocaleString()} seats`, good: d.capacity > 0 });
  if (Math.abs(d.cost) >= 5e5) parts.push({ text: `${d.cost > 0 ? '−' : '+'}${fmtMoney(Math.abs(d.cost))}`, good: d.cost < 0 });
  return parts;
}

export function DeltaLine({ delta }: { delta: ScoreDelta }) {
  const parts = deltaParts(delta);
  if (parts.length === 0) return <span className="delta neutral">No change</span>;
  return (
    <span className="delta-line">
      {parts.map((p, i) => (
        <span key={i} className={`delta ${p.good ? 'up' : 'down'}`}>{p.text}</span>
      ))}
    </span>
  );
}

/** Floating card near the pointer while hovering a control: the live score delta. */
export function HoverDelta() {
  const preview = useStore((s) => s.preview);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const f = (e: PointerEvent) => setPos({ x: e.clientX, y: e.clientY });
    window.addEventListener('pointermove', f);
    return () => window.removeEventListener('pointermove', f);
  }, []);
  if (!preview) return null;
  const left = Math.min(pos.x + 16, window.innerWidth - 300);
  return (
    <div className="hover-delta" style={{ left, top: pos.y + 18 }} role="status">
      <div className="hover-delta-title">{preview.label}</div>
      <DeltaLine delta={preview.delta} />
    </div>
  );
}
