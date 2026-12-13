import { useStore } from '../state/store';
import { scoreCss } from '../three/colors';

const OBSTRUCTION_TEXT = {
  none: '',
  overhang: 'The deck above cuts off the top of the view',
  columns: 'A support column is in the way',
  bench: 'Players on the sideline block the near field',
  rail: 'The front rail cuts across the near touchline',
} as const;

/** Details for the selected seat, with Sit Here and seat-to-seat navigation. */
export function SeatCard() {
  const ev = useStore((s) => s.ev);
  const selected = useStore((s) => s.selectedCell);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const selectCell = useStore((s) => s.selectCell);
  const inside = useStore((s) => s.insideStadium);
  if (selected === null) return null;
  const cell = ev.layout.cells[selected];
  const m = ev.seats[selected];
  if (!cell || !m) return null;
  const tier = ev.layout.tiers[cell.tier];

  const move = (dSeg: number, dRow: number) => {
    const segs = tier.segments.length;
    const seg = (cell.seg + dSeg + segs) % segs;
    const row = Math.max(0, Math.min(tier.rows.length - 1, cell.row + dRow));
    const next = ev.layout.cells.find((c) => c.tier === cell.tier && c.seg === seg && c.row === row);
    if (next) selectCell(next.id);
  };
  const rows: [string, number, string][] = [
    ['Distance', m.distanceScore, `${Math.round(m.distanceFt)} ft to midfield`],
    ['Vertical angle', m.verticalScore, `${m.verticalDeg.toFixed(0)}° down to the field`],
    ['Horizontal angle', m.horizontalScore, `${m.horizontalDeg.toFixed(0)}° off square`],
    ['C-value', m.cValueScore, `${m.cValueIn.toFixed(1)}" over the row in front`],
  ];

  return (
    <div className={`seat-card ${view === 'sit' ? 'sitting' : ''}`} role="dialog" aria-label="Seat details">
      <div className="seat-head">
        <div>
          <strong>{tier.tier.name} · Sec {cell.section} · Row {cell.row + 1}</strong>
          <div className="hint">{Math.round(cell.seats)} seats in this bay · {tier.tier.seatWidthIn}" wide · {tier.tier.rowDepthIn}" rows</div>
        </div>
        <div className="seat-score" style={{ background: scoreCss(m.score) }}>{Math.round(m.score)}</div>
      </div>
      <ul className="breakdown">
        {rows.map(([label, s, detail]) => (
          <li key={label}><div className="bd-row"><span>{label}</span><b style={{ color: scoreCss(s) }}>{Math.round(s)}</b></div><div className="bd-detail">{detail}</div></li>
        ))}
      </ul>
      {m.obstructionKind !== 'none' && m.obstruction > 0.05 && (
        <div className="obstructed">⚠ {OBSTRUCTION_TEXT[m.obstructionKind]} ({Math.round(m.obstruction * 100)}% obstructed)</div>
      )}
      <div className="seat-nav">
        <button className="btn small" onClick={() => move(0, -1)} aria-label="Row down">▼ Row</button>
        <button className="btn small" onClick={() => move(0, 1)} aria-label="Row up">▲ Row</button>
        <button className="btn small" onClick={() => move(-1, 0)} aria-label="Previous section">◀</button>
        <button className="btn small" onClick={() => move(1, 0)} aria-label="Next section">▶</button>
      </div>
      <div className="seat-actions">
        {view !== 'sit'
          ? <button className="btn primary" onClick={() => setView('sit')}>👁 Sit Here</button>
          : <button className="btn primary" onClick={() => setView(inside ? 'explore' : 'orbit')}>Stand up</button>}
        <button className="btn" onClick={() => { selectCell(null); if (view === 'sit') setView(inside ? 'explore' : 'orbit'); }}>Close</button>
      </div>
      {view === 'sit' && <p className="hint">Drag to look around.</p>}
    </div>
  );
}
