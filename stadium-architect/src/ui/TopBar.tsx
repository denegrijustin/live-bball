import { useEffect, useState } from 'react';
import { useStore, type ViewMode } from '../state/store';
import { ShareDialog, SnapshotsDialog, SubmitDialog } from './Dialogs';

export function TopBar() {
  const d = useStore((s) => s.design);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const heatmap = useStore((s) => s.heatmap);
  const toggleHeatmap = useStore((s) => s.toggleHeatmap);
  const setStarted = useStore((s) => s.setStarted);
  const submit = useStore((s) => s.submitToClient);
  const [dialog, setDialog] = useState<'snap' | 'share' | null>(null);
  const [review, setReview] = useState<ReturnType<typeof submit> | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const views: { id: ViewMode; label: string }[] = [
    { id: 'orbit', label: '🛰 Orbit' },
    { id: 'explore', label: '🚶 Explore' },
  ];

  return (
    <header className="topbar">
      <button className="brand" onClick={() => setStarted(false)} title="New commission">
        <span className="logo" aria-hidden>🏟️</span>
        <span className="brand-text"><b>{d.name}</b><small>{d.site.teamName} · {d.site.cityName} · {d.era}</small></span>
      </button>
      <div className="tools">
        <button className="btn icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">↶</button>
        <button className="btn icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">↷</button>
        <div className="seg">
          {views.map((v) => (
            <button key={v.id} className={view === v.id || (v.id === 'orbit' && view === 'sit') ? 'on' : ''} onClick={() => setView(v.id)}>{v.label}</button>
          ))}
        </div>
        <button className={`btn ${heatmap ? 'primary' : ''}`} onClick={toggleHeatmap} aria-pressed={heatmap} title="Sightline heatmap">🌡 Heatmap</button>
        <button className="btn" onClick={() => setDialog('snap')}>📸 Snapshots</button>
        <button className="btn" onClick={() => setDialog('share')}>🔗 Share</button>
        <button className="btn primary" onClick={() => setReview(submit())}>Submit to client</button>
      </div>
      {dialog === 'snap' && <SnapshotsDialog onClose={() => setDialog(null)} />}
      {dialog === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
      {review && <SubmitDialog result={review} onClose={() => setReview(null)} />}
    </header>
  );
}
