import { useStore } from '../../state/store';
import { CHARACTERS, CLIMATES, SITE_TYPES } from '../../engine/site';
import { TYPOLOGIES, typologyAvailable } from '../../engine/tech';
import { fitsSite, SUNKEN_DEPTH } from '../../engine/normalize';
import { Chips, Section, Stepper } from '../Controls';

export function SitePanel() {
  const d = useStore((s) => s.design);
  const ev = useStore((s) => s.ev);
  const setStarted = useStore((s) => s.setStarted);
  const site = d.site;
  const fit = fitsSite(d);
  return (
    <div>
      <Section title={`${site.cityName}`}>
        <dl className="facts">
          <dt>Client</dt><dd>{site.teamName}</dd>
          <dt>Site</dt><dd>{SITE_TYPES[site.type].label}: {SITE_TYPES[site.type].blurb}</dd>
          <dt>Climate</dt><dd>{CLIMATES[site.climate].label}</dd>
          <dt>Character</dt><dd>{CHARACTERS[site.character]}</dd>
          <dt>Lot</dt><dd>{site.lotWidthFt.toLocaleString()} × {site.lotLengthFt.toLocaleString()} ft (E-W × N-S)</dd>
          <dt>Height limit</dt><dd>{site.maxHeightFt} ft · building is {Math.round(ev.layout.heightFt - d.sunkenDepthFt)} ft above street</dd>
          <dt>Footprint</dt><dd>{fit.lot ? 'Fits the lot' : 'Trimmed to fit'}</dd>
        </dl>
        {d.existing && (
          <div className="existing-card">
            <strong>{d.existing.name} · built {d.existing.builtYear}</strong>
            <p>{d.existing.story}</p>
            <p className="hint">Signature traits: {d.existing.signatures.map((s) => s.label).join(' · ')}</p>
          </div>
        )}
        <button className="link" onClick={() => setStarted(false)}>New commission…</button>
      </Section>

      <Section title="Orientation" hint="Bearing of the field's long axis. North-south keeps the low sun out of players' eyes.">
        <Stepper id="orient" label="Field axis" value={site.orientationDeg} step={15} min={0} max={165}
          format={(v) => `${v}° ${v === 0 ? '(N-S)' : v === 90 ? '(E-W)' : ''}`}
          apply={(x, v) => { x.site.orientationDeg = v; }} />
      </Section>

      <Section title="Stadium type" hint="Future types unlock with later eras.">
        <Chips id="typology" value={d.typology}
          options={TYPOLOGIES.map((t) => {
            const a = typologyAvailable(t, d);
            return { value: t.id, label: `${t.name}${a.ok ? '' : ' 🔒'}`, disabled: !a.ok, title: a.ok ? t.blurb : `${t.blurb} (${a.reason})` };
          })}
          apply={(x, v) => { x.typology = v; if (v === 'sunken' && !x.sunkenDepthFt) x.sunkenDepthFt = 30; }} />
        {d.typology === 'sunken' && (
          <Stepper id="sunken" label="Field depth below street" unit=" ft" value={d.sunkenDepthFt} step={SUNKEN_DEPTH.step} min={SUNKEN_DEPTH.min} max={SUNKEN_DEPTH.max}
            apply={(x, v) => { x.sunkenDepthFt = v; }} help="Fans enter at street level mid-bowl. Lower skyline, costly excavation." />
        )}
      </Section>
    </div>
  );
}
