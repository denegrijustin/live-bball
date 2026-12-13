import { useState } from 'react';
import { useStore } from '../state/store';
import { EXISTING_VENUES } from '../engine/existing';
import { CLIMATES, SITE_TYPES } from '../engine/site';
import { SPORTS } from '../engine/sports';
import { ERA_INFO } from '../engine/tech';
import { TEMPLATES, type TemplateId } from '../engine/templates';
import { ERAS, type Climate, type Era, type GameMode, type MarketLevel, type SiteType, type SportId } from '../engine/types';
import { fmtMoney } from './Controls';

const LEVELS: { id: MarketLevel; label: string; blurb: string }[] = [
  { id: 'small', label: 'Small market', blurb: 'Tight budget, loyal crowd.' },
  { id: 'mid', label: 'Mid market', blurb: 'A solid city with room to dream.' },
  { id: 'marquee', label: 'Marquee', blurb: 'Big budget, bigger expectations.' },
];

/** Start screen: build new from a template, or start from an existing venue in its own district. */
export function NewGameDialog() {
  const newGame = useStore((s) => s.newGame);
  const startExisting = useStore((s) => s.startExisting);
  const setStarted = useStore((s) => s.setStarted);
  const hasDesign = useStore((s) => s.past.length > 0 || s.design !== null);
  const profile = useStore((s) => s.profile);
  const [start, setStart] = useState<'new' | 'existing'>('new');
  const [sport, setSport] = useState<SportId>('nfl');
  const [level, setLevel] = useState<MarketLevel>('mid');
  const [siteType, setSiteType] = useState<SiteType | 'random'>('random');
  const [climate, setClimate] = useState<Climate | 'random'>('random');
  const [template, setTemplate] = useState<TemplateId>('classic');
  const [mode, setMode] = useState<GameMode>('quick');
  const [era, setEra] = useState<Era>(2026);
  const [venue, setVenue] = useState(EXISTING_VENUES[0].id);
  const maxEra = mode === 'sandbox' ? 2055 : profile.era;

  const go = () => {
    if (start === 'existing') startExisting(venue, mode);
    else newGame({
      sport, level, mode, template, era: Math.min(era, maxEra) as Era,
      siteType: siteType === 'random' ? undefined : siteType,
      climate: climate === 'random' ? undefined : climate,
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal newgame" role="dialog" aria-modal="true" aria-labelledby="ng-title">
        <h1 id="ng-title">Stadium Architect</h1>
        <p className="tagline">Build the best place in the world to watch a game.</p>

        <div className="seg" role="tablist">
          <button role="tab" aria-selected={start === 'new'} className={start === 'new' ? 'on' : ''} onClick={() => setStart('new')}>New build</button>
          <button role="tab" aria-selected={start === 'existing'} className={start === 'existing' ? 'on' : ''} onClick={() => setStart('existing')}>Existing venue</button>
        </div>

        {start === 'new' ? (
          <>
            <label className="field-label">Sport</label>
            <div className="chips">
              {Object.values(SPORTS).map((s) => (
                <button key={s.id} className={`chip ${sport === s.id ? 'on' : ''}`} disabled={!s.available} onClick={() => setSport(s.id)} title={s.available ? '' : 'Coming in Phase 2'}>
                  {s.name}{s.available ? '' : ' (soon)'}
                </button>
              ))}
            </div>
            <label className="field-label">Market</label>
            <div className="chips">
              {LEVELS.map((l) => (
                <button key={l.id} className={`chip ${level === l.id ? 'on' : ''}`} title={l.blurb} onClick={() => setLevel(l.id)}>
                  {l.label} · {fmtMoney(SPORTS[sport].budget[l.id])}
                </button>
              ))}
            </div>
            <div className="two-col">
              <div>
                <label className="field-label">Site</label>
                <select value={siteType} onChange={(e) => setSiteType(e.target.value as SiteType | 'random')}>
                  <option value="random">Surprise me</option>
                  {Object.entries(SITE_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Climate</label>
                <select value={climate} onChange={(e) => setClimate(e.target.value as Climate | 'random')}>
                  <option value="random">Surprise me</option>
                  {Object.entries(CLIMATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </div>
            </div>
            <label className="field-label">Starting design (Auto-Build)</label>
            <div className="template-grid">
              {TEMPLATES.map((t) => (
                <button key={t.id} className={`template ${template === t.id ? 'on' : ''}`} onClick={() => setTemplate(t.id)}>
                  <strong>{t.name}</strong><span>{t.blurb}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="hint">Take over a stadium that's already standing, in a district with its own history. Keep its soul and reuse what works: renovating a tier costs a fraction of rebuilding it.</p>
            <div className="venue-list">
              {EXISTING_VENUES.map((v) => (
                <button key={v.id} className={`venue ${venue === v.id ? 'on' : ''}`} onClick={() => setVenue(v.id)}>
                  <strong>{v.name}</strong>
                  <span className="badge">{v.builtYear} · {SITE_TYPES[v.siteType].label}</span>
                  <em>{v.archetype}</em>
                  <span>{v.story}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="two-col">
          <div>
            <label className="field-label">Mode</label>
            <div className="chips">
              <button className={`chip ${mode === 'quick' ? 'on' : ''}`} onClick={() => setMode('quick')} title="Budget and brief; earns reputation">Commission</button>
              <button className={`chip ${mode === 'sandbox' ? 'on' : ''}`} onClick={() => setMode('sandbox')} title="Unlimited budget, all eras">Sandbox</button>
            </div>
          </div>
          {start === 'new' && (
            <div>
              <label className="field-label">Era</label>
              <select value={era} onChange={(e) => setEra(Number(e.target.value) as Era)}>
                {ERAS.map((e) => <option key={e} value={e} disabled={e > maxEra}>{e} · {ERA_INFO[e].name}{e > maxEra ? ` (🔒 ${ERA_INFO[e].unlockRep} rep)` : ''}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="modal-actions">
          {hasDesign && <button className="btn" onClick={() => setStarted(true)}>Back to my stadium</button>}
          <button className="btn primary big" onClick={go}>{start === 'new' ? 'Start building' : 'Take the commission'}</button>
        </div>
        <p className="hint center">Fictional cities, teams and venues only. Progress saves on this device.</p>
      </div>
    </div>
  );
}
