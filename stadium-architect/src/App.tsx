import { lazy, Suspense, useEffect, useState } from 'react';
import { useStore, type TabId } from './state/store';
import { TopBar } from './ui/TopBar';
import { ScorePanel } from './ui/ScorePanel';
import { Advisor } from './ui/Advisor';
import { SeatCard } from './ui/SeatCard';
import { HoverDelta } from './ui/Controls';
import { NewGameDialog } from './ui/NewGameDialog';
import { ExploreHud } from './ui/ExploreHud';
import { SitePanel } from './ui/panels/SitePanel';
import { DistrictPanel } from './ui/panels/DistrictPanel';
import { BowlPanel } from './ui/panels/BowlPanel';
import { TechPanel } from './ui/panels/TechPanel';
import { ExteriorPanel, LockedPanel } from './ui/panels/ExteriorPanel';

const Scene = lazy(() => import('./three/Scene').then((m) => ({ default: m.Scene })));

const TABS: { id: TabId; label: string; locked?: boolean }[] = [
  { id: 'site', label: 'Site & Orientation' },
  { id: 'district', label: 'District' },
  { id: 'bowl', label: 'Bowl & Seating' },
  { id: 'roof', label: 'Roof & Canopy', locked: true },
  { id: 'concourses', label: 'Concourses', locked: true },
  { id: 'premium', label: 'Premium', locked: true },
  { id: 'amenities', label: 'Food & Amenities', locked: true },
  { id: 'tech', label: 'Entertainment & Tech' },
  { id: 'exterior', label: 'Exterior & Identity' },
];

export default function App() {
  const started = useStore((s) => s.started);
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const view = useStore((s) => s.view);
  const toast = useStore((s) => s.toast);
  const showToast = useStore((s) => s.showToast);
  const [panelOpen, setPanelOpen] = useState(true);
  const [scoresOpen, setScoresOpen] = useState(true);

  useEffect(() => {
    if (!toast || view === 'explore') return;
    const id = setTimeout(() => showToast(null), 2500);
    return () => clearTimeout(id);
  }, [toast, view, showToast]);

  const exploring = view === 'explore';
  return (
    <div className={`app ${exploring ? 'exploring' : ''}`}>
      <TopBar />
      <main className="main">
        {!exploring && (
          <nav className={`layers ${panelOpen ? 'open' : 'closed'}`} aria-label="Design layers">
            <button className="drawer-toggle" onClick={() => setPanelOpen(!panelOpen)} aria-expanded={panelOpen}>{panelOpen ? '◀' : '▶ Build'}</button>
            {panelOpen && (
              <>
                <div className="tabs" role="tablist">
                  {TABS.map((t, i) => (
                    <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab ${tab === t.id ? 'on' : ''} ${t.locked ? 'locked' : ''}`} onClick={() => setTab(t.id)}>
                      <span className="tab-n">{i + 1}</span>{t.label}{t.locked ? ' ·soon' : ''}
                    </button>
                  ))}
                </div>
                <div className="panel" role="tabpanel">
                  {tab === 'site' && <SitePanel />}
                  {tab === 'district' && <DistrictPanel />}
                  {tab === 'bowl' && <BowlPanel />}
                  {tab === 'tech' && <TechPanel />}
                  {tab === 'exterior' && <ExteriorPanel />}
                  {(tab === 'roof' || tab === 'concourses' || tab === 'premium' || tab === 'amenities') && <LockedPanel id={tab} />}
                </div>
              </>
            )}
          </nav>
        )}
        <div className="viewport">
          <Suspense fallback={<div className="loading">Pouring concrete…</div>}>
            <Scene />
          </Suspense>
          {!exploring && <Advisor />}
          {exploring && <ExploreHud />}
          <SeatCard />
          {toast && !exploring && <div className="toast" role="status">{toast}</div>}
          {view === 'orbit' && <div className="view-hint">Click any seat to inspect it · drag to orbit · scroll to zoom</div>}
        </div>
        {!exploring && (
          <div className={`scores-wrap ${scoresOpen ? 'open' : 'closed'}`}>
            <button className="drawer-toggle right" onClick={() => setScoresOpen(!scoresOpen)} aria-expanded={scoresOpen}>{scoresOpen ? '▶' : '◀ Scores'}</button>
            {scoresOpen && <ScorePanel />}
          </div>
        )}
      </main>
      <HoverDelta />
      {!started && <NewGameDialog />}
    </div>
  );
}
