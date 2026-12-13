import { useStore } from '../../state/store';
import { ERA_INFO, TECH, TYPOLOGIES, techAvailable, type TechDef } from '../../engine/tech';
import { ERAS, type Era } from '../../engine/types';
import { Chips, Section, fmtMoney } from '../Controls';

export function TechPanel() {
  const d = useStore((s) => s.design);
  const profile = useStore((s) => s.profile);
  const sandbox = d.mode === 'sandbox';
  const maxEra = sandbox ? 2055 : profile.era;
  return (
    <div>
      <Section title="Tech Lab" hint="Today's best ideas and what designers imagine next. Install tech to change limits and scores.">
        <div className="profile">
          <span>Reputation <b>{profile.reputation}</b></span>
          <span>Commissions <b>{profile.commissions}</b></span>
          <span>Era unlocked <b>{profile.era}</b></span>
        </div>
        <Chips id="era" label="Commission era" value={d.era}
          options={ERAS.map((e) => ({ value: e, label: `${e} ${ERA_INFO[e].name}`, disabled: e > maxEra, title: e > maxEra ? `Reach ${ERA_INFO[e].unlockRep} reputation` : ERA_INFO[e].tagline }))}
          apply={(x, v) => { x.era = v as Era; }} />
        <p className="hint">{ERA_INFO[d.era].tagline}</p>
      </Section>
      {ERAS.map((era) => (
        <Section key={era} title={`${era} · ${ERA_INFO[era].name}`}>
          <div className="tech-list">
            {TECH.filter((t) => t.era === era).map((t) => <TechCard key={t.id} t={t} />)}
          </div>
          {TYPOLOGIES.filter((t) => t.era === era && t.phase > 1).map((t) => (
            <div key={t.id} className="tech-card future">
              <div className="tech-head"><strong>{t.name}</strong><span className="badge">New stadium type · coming</span></div>
              <p>{t.blurb}</p>
            </div>
          ))}
        </Section>
      ))}
    </div>
  );
}

function TechCard({ t }: { t: TechDef }) {
  const d = useStore((s) => s.design);
  const ev = useStore((s) => s.ev);
  const profile = useStore((s) => s.profile);
  const update = useStore((s) => s.update);
  const setPreview = useStore((s) => s.setPreview);
  const installed = d.tech.includes(t.id);
  const avail = techAvailable(t, d, profile.reputation);
  const cost = t.flatCost + t.perSeatCost * ev.capacity;
  const toggle = (x: typeof d) => {
    x.tech = installed ? x.tech.filter((id) => id !== t.id) : [...x.tech, t.id];
  };
  return (
    <div className={`tech-card ${installed ? 'installed' : ''} ${avail.ok ? '' : 'locked'}`}>
      <div className="tech-head">
        <strong>{t.name}</strong>
        <span className="badge">{t.category}</span>
      </div>
      <p>{t.blurb}</p>
      <p className="inspo">Inspired by: {t.inspiration}</p>
      <div className="tech-foot">
        <span>{cost > 0 ? fmtMoney(cost) : 'Saves money'}{t.phase > 1 ? ' · full effect in a later phase' : ''}</span>
        <button
          className={`btn ${installed ? '' : 'primary'}`}
          disabled={!avail.ok && !installed}
          title={avail.reason}
          onPointerEnter={() => setPreview(`${installed ? 'Remove' : 'Install'} ${t.name}`, toggle)}
          onPointerLeave={() => setPreview(null)}
          onClick={() => update(`tech:${t.id}`, toggle)}
        >
          {installed ? 'Remove' : avail.ok ? 'Install' : `🔒 ${avail.reason}`}
        </button>
      </div>
    </div>
  );
}
