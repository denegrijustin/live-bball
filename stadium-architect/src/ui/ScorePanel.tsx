import { Fragment, useState } from 'react';
import { useStore } from '../state/store';
import { overallFor } from '../engine/evaluate';
import { PHILOSOPHIES } from '../engine/scoring/overall';
import type { Philosophy } from '../engine/types';
import type { Component } from '../engine/scoring/common';
import { DeltaLine, fmtMoney } from './Controls';
import { scoreCss } from '../three/colors';

const PILLARS = [
  { key: 'design', label: 'Design', icon: '◆' },
  { key: 'comfort', label: 'Comfort', icon: '◉' },
  { key: 'sightlines', label: 'Sightlines', icon: '◎' },
  { key: 'entertainment', label: 'Entertainment', icon: '✦' },
] as const;

export function ScorePanel() {
  const ev = useStore((s) => s.ev);
  const philosophy = useStore((s) => s.philosophy);
  const setPhilosophy = useStore((s) => s.setPhilosophy);
  const preview = useStore((s) => s.preview);
  const lastChange = useStore((s) => s.lastChange);
  const [open, setOpen] = useState<string | null>('sightlines');
  const overall = overallFor(ev, philosophy);
  const d = ev.design;
  const budget = d.budget;
  const over = budget !== null && ev.cost.total > budget;
  const delta = preview?.delta;
  const range = ev.sport.capacity;

  return (
    <aside className="score-panel" aria-label="Scores">
      <div className="overall">
        <div className="overall-score" style={{ color: scoreCss(overall.score) }}>
          {Math.round(overall.score)}
          {delta && Math.round(delta.overall) !== 0 && <span className={`mini-delta ${delta.overall > 0 ? 'up' : 'down'}`}>{delta.overall > 0 ? '+' : ''}{Math.round(delta.overall)}</span>}
        </div>
        <div>
          <div className="grade">{overall.grade} · {'★'.repeat(Math.floor(overall.stars))}{overall.stars % 1 ? '½' : ''}</div>
          <select aria-label="Weighting philosophy" value={philosophy} onChange={(e) => setPhilosophy(e.target.value as Philosophy)}>
            {Object.values(PHILOSOPHIES).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="hint">{PHILOSOPHIES[philosophy].blurb}</div>
        </div>
      </div>
      {overall.penalties.map((p) => <div key={p.label} className="penalty">−{p.points.toFixed(1)} {p.label}</div>)}

      <div className="pillars">
        {PILLARS.map((p) => {
          const pr = ev.pillars[p.key];
          const dv = delta?.[p.key];
          return (
            <div key={p.key} className="pillar">
              <button className="pillar-head" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? null : p.key)}>
                <span className="pillar-name">{p.icon} {p.label}</span>
                <span className="pillar-score">
                  {Math.round(pr.score)}
                  {dv !== undefined && Math.round(dv) !== 0 && <span className={`mini-delta ${dv > 0 ? 'up' : 'down'}`}>{dv > 0 ? '+' : ''}{Math.round(dv)}</span>}
                </span>
              </button>
              <div className="bar"><div style={{ width: `${pr.score}%`, background: scoreCss(pr.score) }} /></div>
              {open === p.key && <Breakdown components={pr.components} />}
            </div>
          );
        })}
      </div>

      <dl className="facts compact">
        <dt>Capacity</dt>
        <dd className={ev.capacity < range.min || ev.capacity > range.max ? 'warn' : ''}>
          {ev.capacity.toLocaleString()} <small>(brief {Math.round(range.min / 1000)}k–{Math.round(range.max / 1000)}k)</small>
        </dd>
        <dt>Cost</dt>
        <dd className={over ? 'warn' : ''}>{fmtMoney(ev.cost.total)}{budget !== null && <small> / {fmtMoney(budget)}</small>}</dd>
        <dt>Attendance</dt><dd>{ev.economics.attendance.toLocaleString()} <small>({Math.round(ev.economics.fillRate * 100)}% full)</small></dd>
        <dt>Revenue</dt><dd>{fmtMoney(ev.economics.annualRevenue)}/yr</dd>
        <dt>Crowd noise</dt><dd>~{Math.round(ev.pillars.entertainment.peakDb)} dB peak</dd>
      </dl>
      {lastChange && Date.now() - lastChange.at < 15000 && !preview && (
        <div className="last-change"><small>Last change</small><DeltaLine delta={lastChange.delta} /></div>
      )}
      <details className="cost-lines">
        <summary>Cost breakdown</summary>
        <dl className="facts compact">
          {ev.cost.lines.map((l) => (<Fragment key={l.label}><dt>{l.label}</dt><dd>{fmtMoney(l.amount)}</dd></Fragment>))}
        </dl>
      </details>
    </aside>
  );
}

function Breakdown({ components }: { components: Component[] }) {
  return (
    <ul className="breakdown">
      {components.map((c) => (
        <li key={c.key}>
          <div className="bd-row"><span>{c.label}</span><b style={{ color: scoreCss(c.score) }}>{Math.round(c.score)}</b></div>
          <div className="bd-detail">{c.detail}</div>
        </li>
      ))}
    </ul>
  );
}
