import type { Evaluation } from './evaluate';
import { CLIMATES } from './site';
import { MATERIAL_FIT } from './scoring/design';
import type { FacadeMaterial, StadiumDesign } from './types';

/** One clear tip at a time. Each tip may carry a one-click fix. */
export interface Tip {
  id: string;
  /** Higher = more important. Roughly "points of overall score at stake". */
  priority: number;
  text: string;
  fixLabel?: string;
  fix?: (d: StadiumDesign) => void;
}

const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`);

export function adviseAll(ev: Evaluation): Tip[] {
  const tips: Tip[] = [];
  const d = ev.design;
  const s = ev.pillars.sightlines;
  const c = ev.pillars.comfort;
  const range = ev.sport.capacity;

  if (d.budget !== null && ev.cost.total > d.budget) {
    const over = ev.cost.total - d.budget;
    tips.push({ id: 'budget', priority: 30, text: `You're $${Math.round(over / 1e6)}M over budget. Trim upper-tier rows, drop a technology or pick a cheaper facade.` });
  }
  if (ev.capacity < range.min) {
    tips.push({
      id: 'cap-low', priority: 25,
      text: `The client wants at least ${fmtK(range.min)} seats; you have ${fmtK(ev.capacity)}. Add rows to the top tier.`,
      fixLabel: 'Add 4 rows up top', fix: (x) => { x.bowl.tiers[x.bowl.tiers.length - 1].rows += 4; },
    });
  } else if (ev.capacity > range.max) {
    tips.push({
      id: 'cap-high', priority: 22,
      text: `${fmtK(ev.capacity)} seats is past the ${fmtK(range.max)} brief, and empty seats kill the noise. Drop some upper rows.`,
      fixLabel: 'Remove 4 rows up top', fix: (x) => { x.bowl.tiers[x.bowl.tiers.length - 1].rows -= 4; },
    });
  }

  ev.layout.tiers.forEach((t, k) => {
    const ts = s.tiers[k];
    if (ts && ts.meanCValueIn < 2.4 && ts.seats > 3000) {
      const tier = t.tier;
      const optimized = tier.rakeMode === 'optimized';
      tips.push({
        id: `cvalue-${k}`, priority: 12 + (2.4 - ts.meanCValueIn) * 4,
        text: `${tier.name} fans watch the back of heads (C-value ${ts.meanCValueIn.toFixed(1)}"). ${optimized
          ? 'The tier sits too high over the field for any legal rake: lower it or pull it back.'
          : 'Switch to optimized risers so every row clears the one in front.'}`,
        fixLabel: optimized ? (k > 0 ? 'Lower the tier 6 ft' : 'Lower front row 2 ft') : 'Optimize risers',
        fix: optimized
          ? (x) => { if (k > 0) x.bowl.tiers[k].levelGapFt -= 6; else x.bowl.frontRowHeightFt -= 2; }
          : (x) => { x.bowl.tiers[k].rakeMode = 'optimized'; x.bowl.tiers[k].targetCValueIn = 3; },
      });
    }
  });

  if (s.obstructedBy.columns > 1500) {
    const k = d.bowl.tiers.findIndex((t, i) => i > 0 && t.support === 'columns');
    tips.push({
      id: 'columns', priority: 10 + s.obstructedBy.columns / 600,
      text: `Columns block the view from ${fmtK(s.obstructedBy.columns)} seats. A cantilevered deck costs more but clears them.`,
      fixLabel: 'Switch to cantilever', fix: (x) => { if (k > 0) x.bowl.tiers[k].support = 'cantilever'; },
    });
  }
  if (s.obstructedBy.overhang > 1500) {
    let k = 1;
    d.bowl.tiers.forEach((t, i) => { if (i > 0 && t.overhangFt > (d.bowl.tiers[k]?.overhangFt ?? -1)) k = i; });
    tips.push({
      id: 'overhang', priority: 10 + s.obstructedBy.overhang / 600,
      text: `The ${d.bowl.tiers[k]?.name ?? 'upper deck'} overhang hides high punts from ${fmtK(s.obstructedBy.overhang)} seats below. Shorten it or raise it.`,
      fixLabel: 'Trim overhang 10 ft', fix: (x) => { if (x.bowl.tiers[k]) x.bowl.tiers[k].overhangFt -= 10; },
    });
  }
  const far = s.tiers.reduce((m, t) => Math.max(m, t.maxDistanceFt), 0);
  if (far > 470 && d.bowl.tiers.length > 1) {
    const k = d.bowl.tiers.length - 1;
    tips.push({
      id: 'far', priority: 8 + (far - 470) / 15,
      text: `Back rows are ${Math.round(far)} ft from the action. A deeper overhang pulls the top deck closer.`,
      fixLabel: 'Overhang +8 ft', fix: (x) => { x.bowl.tiers[k].overhangFt += 8; },
    });
  }

  const egress = c.components.find((x) => x.key === 'egress');
  if (egress && egress.score < 70) {
    tips.push({
      id: 'egress', priority: 9, text: `It takes ${c.egressMinutes.toFixed(1)} min to empty the stands (aim for 8). Add vomitories.`,
      fixLabel: 'Closer vomitories', fix: (x) => { for (const t of x.bowl.tiers) t.vomitorySpacingFt -= 15; },
    });
  }
  const conc = c.components.find((x) => x.key === 'concourse');
  if (conc && conc.score < 65) {
    tips.push({
      id: 'concourse', priority: 8, text: `Concourses are jammed at ${c.sqftPerPatron.toFixed(1)} sq ft per fan. Widen them.`,
      fixLabel: 'Widen concourses 8 ft', fix: (x) => { for (const t of x.bowl.tiers) t.concourseWidthFt += 8; },
    });
  }
  const minWidth = Math.min(...d.bowl.tiers.map((t) => t.seatWidthIn));
  if (minWidth < 19.5) {
    tips.push({
      id: 'width', priority: 7, text: `${minWidth}" seats feel like an airline. 20-21" is the modern standard.`,
      fixLabel: 'Seats to 20"', fix: (x) => { for (const t of x.bowl.tiers) t.seatWidthIn = Math.max(t.seatWidthIn, 20); },
    });
  }
  if (d.bowl.accessibleSeatPct < 1) {
    tips.push({
      id: 'ada', priority: 14, text: `Only ${d.bowl.accessibleSeatPct}% accessible seating; 1% is the legal floor. Add wheelchair platforms.`,
      fixLabel: 'Set to 1.2%', fix: (x) => { x.bowl.accessibleSeatPct = 1.2; },
    });
  }
  const shade = c.components.find((x) => x.key === 'shade');
  if (shade && shade.score < 60 && CLIMATES[d.site.climate].coverNeed >= 0.6) {
    tips.push({ id: 'shade', priority: 7, text: `${CLIMATES[d.site.climate].label} summers bake uncovered seats. Deeper overhangs shade the rows below; climate-controlled seats arrive in the 2032 era.` });
  }
  const mat = MATERIAL_FIT[d.site.character][d.exterior.facade];
  if (mat < 70) {
    const best = (Object.entries(MATERIAL_FIT[d.site.character]) as [FacadeMaterial, number][]).sort((a, b) => b[1] - a[1])[0][0];
    tips.push({
      id: 'material', priority: 6, text: `A ${d.exterior.facade} facade feels out of place in this ${d.site.character} city. Locals would love ${best}.`,
      fixLabel: `Use ${best}`, fix: (x) => { x.exterior.facade = best; },
    });
  }
  const orient = ev.pillars.design.components.find((x) => x.key === 'orientation');
  if (orient && orient.score < 80) {
    tips.push({ id: 'orient', priority: 5, text: 'Run the field north-south so the low sun isn’t in a quarterback’s eyes.', fixLabel: 'Orient N-S', fix: (x) => { x.site.orientationDeg = 0; } });
  }
  if (ev.economics.fillRate < 0.9) {
    tips.push({ id: 'fill', priority: 9, text: `Only ${Math.round(ev.economics.fillRate * 100)}% of seats sell on a typical day. A smaller, better bowl would be louder.` });
  }
  if (tips.length === 0) {
    tips.push({ id: 'great', priority: 0, text: 'This is a strong stadium. Try Sit Here on an upper-deck corner seat: that is where great bowls are won.' });
  }
  return tips.sort((a, b) => b.priority - a.priority);
}
