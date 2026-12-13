import { useMemo } from 'react';
import { useStore } from '../state/store';
import { adviseAll } from '../engine/advisor';

/** A friendly advisor: one clear tip at a time, with a one-click fix when there is one. */
export function Advisor() {
  const ev = useStore((s) => s.ev);
  const tipIndex = useStore((s) => s.tipIndex);
  const nextTip = useStore((s) => s.nextTip);
  const update = useStore((s) => s.update);
  const setPreview = useStore((s) => s.setPreview);
  const tips = useMemo(() => adviseAll(ev), [ev]);
  const tip = tips[tipIndex % tips.length];
  if (!tip) return null;
  return (
    <div className="advisor" role="status" aria-live="polite">
      <div className="advisor-avatar" aria-hidden>🏗️</div>
      <div className="advisor-body">
        <p>{tip.text}</p>
        <div className="advisor-actions">
          {tip.fix && (
            <button className="btn primary small"
              onPointerEnter={() => setPreview(tip.fixLabel ?? 'Fix', tip.fix!)}
              onPointerLeave={() => setPreview(null)}
              onClick={() => { setPreview(null); update(`fix:${tip.id}`, tip.fix!); }}
            >{tip.fixLabel ?? 'Fix it'}</button>
          )}
          {tips.length > 1 && <button className="btn small" onClick={nextTip}>Next tip ({(tipIndex % tips.length) + 1}/{tips.length})</button>}
        </div>
      </div>
    </div>
  );
}
