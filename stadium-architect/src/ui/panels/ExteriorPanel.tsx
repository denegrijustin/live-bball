import { useStore } from '../../state/store';
import { MATERIAL_FIT } from '../../engine/scoring/design';
import type { FacadeMaterial } from '../../engine/types';
import { Chips, Section } from '../Controls';

const MATERIALS: FacadeMaterial[] = ['brick', 'glass', 'steel', 'timber', 'stone'];

export function ExteriorPanel() {
  const d = useStore((s) => s.design);
  const update = useStore((s) => s.update);
  const fit = MATERIAL_FIT[d.site.character];
  return (
    <div>
      <Section title="Name & identity">
        <label className="field">
          <span>Stadium name</span>
          <input value={d.name} maxLength={48} onChange={(e) => update('name', (x) => { x.name = e.target.value; })} />
        </label>
        <label className="field">
          <span>Home team</span>
          <input value={d.site.teamName} maxLength={32} onChange={(e) => update('team', (x) => { x.site.teamName = e.target.value; })} />
        </label>
        <div className="color-row">
          <label className="field"><span>Accent</span>
            <input type="color" value={d.exterior.accentColor} onChange={(e) => update('accent', (x) => { x.exterior.accentColor = e.target.value; })} />
          </label>
          <label className="field"><span>Seats</span>
            <input type="color" value={d.exterior.seatColor} onChange={(e) => update('seatcolor', (x) => { x.exterior.seatColor = e.target.value; })} />
          </label>
        </div>
      </Section>
      <Section title="Facade" hint={`Fit with this ${d.site.character} city shown in brackets.`}>
        <Chips id="facade" value={d.exterior.facade}
          options={MATERIALS.map((m) => ({ value: m, label: `${m[0].toUpperCase()}${m.slice(1)} (${fit[m]})` }))}
          apply={(x, v) => { x.exterior.facade = v; }} />
      </Section>
    </div>
  );
}

const LOCKED_INFO: Record<string, { title: string; phase: number; text: string; now: string }> = {
  roof: { title: 'Roof & Canopy', phase: 3, text: 'Open, canopy, fixed, retractable and translucent ETFE roofs, with climate, acoustics and shade effects.', now: 'Open air. Upper-tier overhangs already shade the rows below.' },
  concourses: { title: 'Concourses & Circulation', phase: 3, text: 'Open-to-bowl concourses, ramps, elevators, gates and ingress simulation.', now: 'Each tier has a concourse; set its width and exits in Bowl & Seating.' },
  premium: { title: 'Premium', phase: 3, text: 'Suites, clubs and field-level lounges with their own revenue model.', now: 'No premium product yet; use a high level gap to reserve a suite level.' },
  amenities: { title: 'Food & Amenities', phase: 3, text: 'Restrooms, concessions, food variety, kids zones and wait times.', now: 'Standard package: 14 restroom fixtures and 4 points of sale per 1,000 fans.' },
};

export function LockedPanel({ id }: { id: keyof typeof LOCKED_INFO }) {
  const info = LOCKED_INFO[id];
  return (
    <Section title={info.title}>
      <p>{info.text}</p>
      <p className="hint">Arrives in Phase {info.phase}. For now: {info.now}</p>
    </Section>
  );
}
