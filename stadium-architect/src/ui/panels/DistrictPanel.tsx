import { useStore } from '../../state/store';
import { PARCEL_USES, USES } from '../../engine/district';
import { Chips, Section, fmtMoney } from '../Controls';
import { PlanMap } from '../PlanMap';

export function DistrictPanel() {
  const d = useStore((s) => s.design);
  const ev = useStore((s) => s.ev);
  const selected = useStore((s) => s.selectedParcel);
  const selectParcel = useStore((s) => s.selectParcel);
  const setView = useStore((s) => s.setView);
  const ds = ev.district;
  const idx = d.district.parcels.findIndex((p) => p.id === selected);
  const parcel = idx >= 0 ? d.district.parcels[idx] : null;
  return (
    <div>
      <Section title="Stadium district" hint="The plot around your stadium. Click a block on the map (or in 3D) to plan it, then walk it in Explore.">
        <PlanMap mode="district" size={300} onPickParcel={selectParcel} selectedParcel={selected} />
        <button className="btn primary block" onClick={() => setView('explore')}>Walk the district</button>
      </Section>
      {parcel ? (
        <Section title={parcel.heritage ? `${parcel.heritage} (heritage)` : `Block ${parcel.id.slice(1)}`} hint={USES[parcel.use].blurb}>
          <p className="hint">{Math.round((parcel.w * parcel.h) / 43560 * 10) / 10} acres</p>
          <Chips id={`parcel-${parcel.id}`} value={parcel.use}
            options={PARCEL_USES.map((u) => ({ value: u, label: USES[u].label }))}
            apply={(x, v) => { x.district.parcels[idx].use = v; }} />
        </Section>
      ) : (
        <Section title="Pick a block"><p className="hint">Select a block on the map to change its use.</p></Section>
      )}
      <Section title="District report">
        <dl className="facts">
          <dt>Getting there</dt><dd>{Math.round(ev.pillars.comfort.components.find((c) => c.key === 'arrival')?.score ?? 0)} · moves {Math.round(Math.min(ds.arrivalShare, 1.5) * 100)}% of fans</dd>
          <dt>District life</dt><dd>{Math.round(ds.lifeScore)}</dd>
          <dt>Tailgating</dt><dd>{ds.tailgateAcres.toFixed(1)} acres</dd>
          <dt>Year-round revenue</dt><dd>{fmtMoney(ds.annualRevenue)}/yr</dd>
          <dt>Development cost</dt><dd>{fmtMoney(ds.cost)}</dd>
          {d.district.water !== 'none' && (<><dt>Water</dt><dd>{d.district.water} edge</dd></>)}
          {d.district.rail !== 'none' && (<><dt>Rail line</dt><dd>{d.district.rail} edge (transit ×1.5)</dd></>)}
        </dl>
        <div className="legend">
          {PARCEL_USES.map((u) => <span key={u}><i style={{ background: USES[u].color }} />{USES[u].label} ({ds.counts[u]})</span>)}
        </div>
      </Section>
    </div>
  );
}
