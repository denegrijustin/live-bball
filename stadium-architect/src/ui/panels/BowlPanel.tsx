import { useState } from 'react';
import { useStore } from '../../state/store';
import { LIMITS } from '../../engine/normalize';
import { TEMPLATES, makeTier, templateBowl } from '../../engine/templates';
import { PIECES, type Piece, type SeatingTier, type StadiumDesign } from '../../engine/types';
import { Chips, Section, Stepper } from '../Controls';

export function BowlPanel() {
  const d = useStore((s) => s.design);
  const ev = useStore((s) => s.ev);
  const update = useStore((s) => s.update);
  const useTemplate = useStore((s) => s.useTemplate);
  const setPreview = useStore((s) => s.setPreview);
  const [tierIdx, setTierIdx] = useState(0);
  const k = Math.min(tierIdx, d.bowl.tiers.length - 1);
  const b = d.bowl;

  return (
    <div>
      <Section title="Auto-Build" hint="Start from a template, then make it yours. Keeps your site and identity.">
        <div className="template-grid">
          {TEMPLATES.map((t) => (
            <button key={t.id} className="template" onClick={() => useTemplate(t.id)}
              onPointerEnter={() => setPreview(`${t.name} template`, (x) => { Object.assign(x.bowl, templateBowl(t.id)); })}
              onPointerLeave={() => setPreview(null)}
            >
              <strong>{t.name}</strong>
              <span>{t.blurb}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Field-level geometry">
        <Stepper id="sideline" label="Sideline clearance" unit=" ft" value={b.sidelineClearanceFt} step={2} min={10} max={LIMITS.sidelineClearanceFt.max}
          apply={(x, v) => { x.bowl.sidelineClearanceFt = v; }} help="Room for benches. Closer = more intimate, but the bench crowd blocks the first rows." />
        <Stepper id="endclear" label="End clearance" unit=" ft" value={b.endClearanceFt} step={2} min={10} max={LIMITS.endClearanceFt.max}
          apply={(x, v) => { x.bowl.endClearanceFt = v; }} />
        <Stepper id="corner" label="Bowl shape (corner radius)" value={b.cornerRadiusFt} step={5} min={10} max={160}
          format={(v) => `${v} ft · ${v < 40 ? 'boxy' : v < 100 ? 'rounded' : 'oval'}`}
          apply={(x, v) => { x.bowl.cornerRadiusFt = v; }} />
        <Stepper id="frontrow" label="First row height" unit=" ft" value={b.frontRowHeightFt} step={0.5} min={3} max={20}
          apply={(x, v) => { x.bowl.frontRowHeightFt = v; }} help="A raised first row sees over players on the sideline." />
        <Stepper id="ada" label="Accessible seating" unit="%" value={b.accessibleSeatPct} step={0.1} min={0.5} max={3}
          apply={(x, v) => { x.bowl.accessibleSeatPct = v; }} />
      </Section>

      <Section title="Seating tiers">
        <div className="tier-tabs" role="tablist">
          {b.tiers.map((t, i) => (
            <button key={t.id} role="tab" aria-selected={i === k} className={`tier-tab ${i === k ? 'on' : ''}`} onClick={() => setTierIdx(i)}>
              <span>T{i + 1}</span>
              <small>{Math.round(ev.layout.tiers[i]?.capacity ?? 0).toLocaleString()}</small>
            </button>
          ))}
          <button className="tier-tab add" disabled={b.tiers.length >= LIMITS.tiers.max}
            onPointerEnter={() => setPreview('Add a tier', (x) => { x.bowl.tiers.push(makeTier(x.bowl.tiers.length, { rows: 16 })); })}
            onPointerLeave={() => setPreview(null)}
            onClick={() => { update('add-tier', (x) => { x.bowl.tiers.push(makeTier(x.bowl.tiers.length, { rows: 16 })); }); setTierIdx(b.tiers.length); }}
          >+ Tier</button>
        </div>
        <TierEditor k={k} tier={b.tiers[k]} />
        {b.tiers.length > 1 && k > 0 && (
          <button className="link danger" onClick={() => { update('remove-tier', (x) => { x.bowl.tiers.splice(k, 1); }); setTierIdx(k - 1); }}>
            Remove {b.tiers[k].name}
          </button>
        )}
      </Section>
    </div>
  );
}

function TierEditor({ k, tier }: { k: number; tier: SeatingTier }) {
  const ev = useStore((s) => s.ev);
  const stats = ev.pillars.sightlines.tiers[k];
  const lt = ev.layout.tiers[k];
  const set = (f: (t: SeatingTier) => void) => (x: StadiumDesign) => f(x.bowl.tiers[k]);
  const id = (s: string) => `${s}-${k}`;
  return (
    <div className="tier-editor">
      <div className="tier-stats">
        <span>Avg seat <b>{Math.round(stats?.mean ?? 0)}</b></span>
        <span>C-value <b>{(stats?.meanCValueIn ?? 0).toFixed(1)}"</b></span>
        <span>Rake <b>{Math.round(lt?.meanRakeDeg ?? 0)}°</b></span>
        <span>Farthest <b>{Math.round(stats?.maxDistanceFt ?? 0)} ft</b></span>
      </div>
      <Stepper id={id('rows')} label="Rows" value={tier.rows} step={1} min={5} max={60} apply={(x, v) => set((t) => { t.rows = v; })(x)} />
      <Stepper id={id('width')} label="Seat width" unit='"' value={tier.seatWidthIn} step={0.5} min={18} max={24} apply={(x, v) => set((t) => { t.seatWidthIn = v; })(x)} />
      <Stepper id={id('depth')} label="Row depth (legroom)" unit='"' value={tier.rowDepthIn} step={1} min={30} max={40} apply={(x, v) => set((t) => { t.rowDepthIn = v; })(x)} />
      <Chips id={id('rakemode')} label="Risers" value={tier.rakeMode}
        options={[{ value: 'constant', label: 'Constant rake' }, { value: 'optimized', label: 'Optimized (target C)' }]}
        apply={(x, v) => set((t) => { t.rakeMode = v; })(x)} />
      {tier.rakeMode === 'constant'
        ? <Stepper id={id('rake')} label="Rake" unit="°" value={tier.rakeDeg} step={0.5} min={12} max={37} apply={(x, v) => set((t) => { t.rakeDeg = v; })(x)} help="Steeper = better views over heads, but vertigo above ~32°." />
        : <Stepper id={id('cval')} label="Target C-value" unit='"' value={tier.targetCValueIn} step={0.1} min={2.4} max={6} apply={(x, v) => set((t) => { t.targetCValueIn = v; })(x)} help='2.4" acceptable, 3.5" good, 4.7" excellent. Capped by the max legal rake.' />}
      {k > 0 && (
        <>
          <Stepper id={id('overhang')} label="Overhang" unit=" ft" value={tier.overhangFt} step={2} min={0} max={85} apply={(x, v) => set((t) => { t.overhangFt = v; })(x)} help="Pulls the deck closer and shades seats below, but can hide high punts." />
          <Stepper id={id('gap')} label="Level gap (concourse/suites)" unit=" ft" value={tier.levelGapFt} step={1} min={12} max={60} apply={(x, v) => set((t) => { t.levelGapFt = v; })(x)} />
          <Stepper id={id('setback')} label="Setback" unit=" ft" value={tier.setbackFt} step={1} min={0} max={40} apply={(x, v) => set((t) => { t.setbackFt = v; })(x)} />
          <Chips id={id('support')} label="Structure" value={tier.support}
            options={[{ value: 'cantilever', label: 'Cantilever' }, { value: 'columns', label: 'Columns (cheaper)' }]}
            apply={(x, v) => set((t) => { t.support = v; })(x)} />
        </>
      )}
      <CoverageRing k={k} tier={tier} />
      <Stepper id={id('vom')} label="Vomitory spacing" unit=" ft" value={tier.vomitorySpacingFt} step={5} min={50} max={240} apply={(x, v) => set((t) => { t.vomitorySpacingFt = v; })(x)} help="Closer exits empty the stands faster but cost seats." />
      <Stepper id={id('conc')} label="Concourse width" unit=" ft" value={tier.concourseWidthFt} step={2} min={20} max={80} apply={(x, v) => set((t) => { t.concourseWidthFt = v; })(x)} />
    </div>
  );
}

const RING_POS: Record<Piece, [number, number]> = {
  NW: [0, 0], N: [1, 0], NE: [2, 0], W: [0, 1], E: [2, 1], SW: [0, 2], S: [1, 2], SE: [2, 2],
};

/** Eight toggles laid out around the field: where this tier has seats. */
function CoverageRing({ k, tier }: { k: number; tier: SeatingTier }) {
  const update = useStore((s) => s.update);
  const setPreview = useStore((s) => s.setPreview);
  const toggle = (p: Piece) => (x: StadiumDesign) => { x.bowl.tiers[k].coverage[p] = !x.bowl.tiers[k].coverage[p]; };
  return (
    <div className="coverage">
      <div className="stepper-label">Where this tier sits (sidelines N/S, ends E/W)</div>
      <div className="ring">
        {PIECES.map((p) => (
          <button key={p} className={`ring-cell ${tier.coverage[p] ? 'on' : ''}`} style={{ gridColumn: RING_POS[p][0] + 1, gridRow: RING_POS[p][1] + 1 }}
            aria-pressed={tier.coverage[p]} aria-label={`${p} section`}
            onPointerEnter={() => setPreview(`${tier.coverage[p] ? 'Remove' : 'Add'} ${p} section`, toggle(p))}
            onPointerLeave={() => setPreview(null)}
            onClick={() => update(`cov-${k}-${p}`, toggle(p))}
          >{p}</button>
        ))}
        <div className="ring-field" style={{ gridColumn: 2, gridRow: 2 }}>field</div>
      </div>
    </div>
  );
}
