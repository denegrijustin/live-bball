import { Fragment, useState } from 'react';
import { useStore } from '../state/store';
import { evaluate, overallFor, pillarScores } from '../engine/evaluate';
import { decodeDesign, encodeDesign, parseDesignJson } from '../engine/share';
import { downloadJson } from '../state/persistence';
import { fmtMoney } from './Controls';
import { PlanMap } from './PlanMap';
import { scoreCss } from '../three/colors';

export function SnapshotsDialog({ onClose }: { onClose: () => void }) {
  const snapshots = useStore((s) => s.snapshots);
  const saveSnapshot = useStore((s) => s.saveSnapshot);
  const deleteSnapshot = useStore((s) => s.deleteSnapshot);
  const loadDesign = useStore((s) => s.loadDesign);
  const compareId = useStore((s) => s.compareId);
  const setCompare = useStore((s) => s.setCompare);
  const [name, setName] = useState('');
  const compare = snapshots.find((s) => s.id === compareId);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-label="Design snapshots" onClick={(e) => e.stopPropagation()}>
        <h2>Design snapshots</h2>
        <div className="row">
          <input placeholder="Snapshot name" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" onClick={() => { saveSnapshot(name); setName(''); }}>Save current</button>
        </div>
        <ul className="snap-list">
          {snapshots.length === 0 && <li className="hint">No snapshots yet. Save one, change things, then compare.</li>}
          {snapshots.map((s) => (
            <li key={s.id}>
              <span><b>{s.name}</b> <small>{new Date(s.createdAt).toLocaleString()} · {Math.round(s.overall)}</small></span>
              <span>
                <button className="btn small" onClick={() => setCompare(compareId === s.id ? null : s.id)}>{compareId === s.id ? 'Hide' : 'Compare'}</button>
                <button className="btn small" onClick={() => { loadDesign(s.design); onClose(); }}>Load</button>
                <button className="btn small danger" onClick={() => deleteSnapshot(s.id)} aria-label={`Delete ${s.name}`}>✕</button>
              </span>
            </li>
          ))}
        </ul>
        {compare && <Compare snapshotName={compare.name} other={compare.design} />}
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

function Compare({ snapshotName, other }: { snapshotName: string; other: Parameters<typeof evaluate>[0] }) {
  const ev = useStore((s) => s.ev);
  const philosophy = useStore((s) => s.philosophy);
  const otherEv = evaluate(other);
  const cols = [
    { title: 'Current', ev },
    { title: snapshotName, ev: otherEv },
  ];
  return (
    <div className="compare">
      {cols.map((c) => {
        const p = pillarScores(c.ev);
        const o = overallFor(c.ev, philosophy);
        return (
          <div key={c.title} className="compare-col">
            <h3>{c.title}</h3>
            <PlanMap mode="heatmap" size={240} ev={c.ev} />
            <dl className="facts compact">
              <dt>Overall</dt><dd style={{ color: scoreCss(o.score) }}><b>{Math.round(o.score)}</b> {o.grade}</dd>
              {(['design', 'comfort', 'sightlines', 'entertainment'] as const).map((k) => (
                <Fragment key={k}><dt>{k[0].toUpperCase() + k.slice(1)}</dt><dd>{Math.round(p[k])}</dd></Fragment>
              ))}
              <dt>Capacity</dt><dd>{c.ev.capacity.toLocaleString()}</dd>
              <dt>Cost</dt><dd>{fmtMoney(c.ev.cost.total)}</dd>
            </dl>
          </div>
        );
      })}
    </div>
  );
}

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const design = useStore((s) => s.design);
  const loadDesign = useStore((s) => s.loadDesign);
  const [code, setCode] = useState('');
  const [input, setInput] = useState('');
  const [msg, setMsg] = useState('');
  const makeCode = async () => {
    const c = await encodeDesign(design);
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setMsg('Code copied to clipboard.');
    } catch {
      setMsg('Copy the code below.');
    }
  };
  const importCode = async () => {
    try {
      const d = input.trim().startsWith('{') ? parseDesignJson(input) : await decodeDesign(input);
      loadDesign(d);
      onClose();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      loadDesign(parseDesignJson(await f.text()));
      onClose();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Share and import" onClick={(e) => e.stopPropagation()}>
        <h2>Share & import</h2>
        <div className="row">
          <button className="btn primary" onClick={makeCode}>Get design code</button>
          <button className="btn" onClick={() => downloadJson(design)}>Export JSON</button>
          <label className="btn">Import JSON<input type="file" accept=".json,application/json" hidden onChange={(e) => importFile(e.target.files?.[0])} /></label>
        </div>
        {code && <textarea readOnly value={code} rows={4} onFocus={(e) => e.currentTarget.select()} />}
        <h3>Load a design code</h3>
        <textarea placeholder="Paste a SA1. code or JSON" value={input} onChange={(e) => setInput(e.target.value)} rows={3} />
        <div className="row"><button className="btn primary" onClick={importCode} disabled={!input.trim()}>Load design</button></div>
        {msg && <p className="hint">{msg}</p>}
        <div className="modal-actions"><button className="btn" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

export function SubmitDialog({ onClose, result }: { onClose: () => void; result: { rep: number; overall: number; newEra: boolean } }) {
  const mode = useStore((s) => s.design.mode);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Client review" onClick={(e) => e.stopPropagation()}>
        <h2>Client review</h2>
        <p className="big-score" style={{ color: scoreCss(result.overall) }}>{Math.round(result.overall)}</p>
        {mode === 'sandbox'
          ? <p>Sandbox designs don't earn reputation. Start a Commission to climb the eras.</p>
          : <p>You earned <b>{result.rep}</b> reputation.{result.newEra ? ' A new technology era is unlocked! Start a new commission to use it.' : ''}</p>}
        <p className="hint">Game Day simulations with fan reviews arrive in Phase 3.</p>
        <div className="modal-actions"><button className="btn primary" onClick={onClose}>Keep designing</button></div>
      </div>
    </div>
  );
}
