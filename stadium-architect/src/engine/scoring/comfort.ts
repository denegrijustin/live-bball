import { type BowlLayout, VOM_WIDTH_FT } from '../bowl';
import { clamp100, interp, type Curve } from '../curves';
import { CLIMATES } from '../site';
import type { DistrictStats } from '../district';
import type { TechEffects } from '../tech';
import type { StadiumDesign } from '../types';
import { combine, fmt1, type PillarResult } from './common';

export const SEAT_WIDTH_CURVE: Curve = [[18, 40], [19, 60], [20, 78], [21, 90], [22, 100]];
export const ROW_DEPTH_CURVE: Curve = [[30, 40], [32, 65], [33, 75], [34, 85], [36, 100]];
/** Concourse square feet per patron served. */
export const CONCOURSE_CURVE: Curve = [[1, 25], [2, 55], [3, 80], [4.5, 95], [6, 100]];
export const RESTROOM_CURVE: Curve = [[8, 30], [11, 60], [14, 85], [17, 100]];
export const CONCESSION_CURVE: Curve = [[2, 30], [3, 60], [4, 80], [5, 95], [6, 100]];
export const ACCESS_CURVE: Curve = [[0.5, 30], [1, 75], [1.2, 90], [1.5, 100]];
/** Minutes to clear a tier into its concourse (guidance target: 8). */
export const EGRESS_CURVE: Curve = [[6, 100], [8, 95], [10, 80], [12, 65], [15, 40], [20, 10]];
/** Flow through a vomitory/stair, persons per minute per metre of width. */
export const FLOW_PER_MIN_PER_M = 82;

export interface ComfortResult extends PillarResult {
  coveredShare: number;
  egressMinutes: number;
  sqftPerPatron: number;
}

export function scoreComfort(
  d: StadiumDesign, layout: BowlLayout, coveredSeats: number, fx: TechEffects = {}, ds?: DistrictStats,
): ComfortResult {
  const cap = Math.max(layout.capacity, 1);
  let width = 0;
  let depth = 0;
  let steep = 0;
  let conc = 0;
  let egressW = 0;
  let egressMax = 0;
  for (const t of layout.tiers) {
    const w = t.capacity / cap;
    width += interp(SEAT_WIDTH_CURVE, t.tier.seatWidthIn) * w;
    depth += interp(ROW_DEPTH_CURVE, t.tier.rowDepthIn) * w;
    steep += clamp100(100 - Math.max(0, t.meanRakeDeg - 30) * 9) * w;
    const sqft = (t.coveredLength * t.tier.concourseWidthFt * (fx.concourseMult ?? 1)) / Math.max(t.capacity, 1);
    conc += sqft * w;
    const stairFactor = t.index === 0 ? 1 : 0.85;
    const minutes = t.capacity / Math.max(1, t.vomitories * (VOM_WIDTH_FT * 0.3048) * FLOW_PER_MIN_PER_M * stairFactor);
    egressW += minutes * w;
    egressMax = Math.max(egressMax, minutes);
  }
  const egressMinutes = (0.5 * egressW + 0.5 * egressMax) * (fx.egressMult ?? 1) * (d.typology === 'sunken' ? 0.85 : 1);

  const climate = CLIMATES[d.site.climate];
  const roofCover = d.roof.type === 'open' ? 0 : d.roof.coveragePct / 100;
  const coveredShare = Math.min(1, coveredSeats / cap + roofCover);
  const need = climate.coverNeed * (fx.coverNeedMult ?? 1);
  const shade = need <= 0 ? 100 : clamp100(35 + 65 * Math.min(1, coveredShare / need));

  const amen = (interp(RESTROOM_CURVE, d.amenities.restroomFixturesPer1000) + interp(CONCESSION_CURVE, d.amenities.concessionPosPer1000)) / 2;

  const r = combine([
    { key: 'width', label: 'Seat width', score: width, weight: 0.16, detail: tiersDetail(layout, (t) => `${t.tier.seatWidthIn}"`) },
    { key: 'legroom', label: 'Legroom', score: depth, weight: 0.16, detail: tiersDetail(layout, (t) => `${t.tier.rowDepthIn}"`) },
    { key: 'shade', label: 'Shade & cover', score: shade, weight: 0.13, detail: `${fmt1(coveredShare * 100)}% covered; ${climate.label} wants ${Math.round(need * 100)}%` },
    { key: 'concourse', label: 'Concourse space', score: interp(CONCOURSE_CURVE, conc), weight: 0.13, detail: `${fmt1(conc)} sq ft per fan (aim for 3+)` },
    { key: 'amenities', label: 'Restrooms & food', score: amen, weight: 0.1, detail: `${d.amenities.restroomFixturesPer1000} fixtures, ${d.amenities.concessionPosPer1000} points of sale per 1,000` },
    { key: 'access', label: 'Accessibility', score: interp(ACCESS_CURVE, d.bowl.accessibleSeatPct), weight: 0.1, detail: `${d.bowl.accessibleSeatPct}% wheelchair positions (1% minimum)` },
    { key: 'egress', label: 'Exit time', score: interp(EGRESS_CURVE, egressMinutes), weight: 0.1, detail: `${fmt1(egressMinutes)} min to clear the stands (aim for 8)` },
    { key: 'arrival', label: 'Getting there', score: ds?.arrivalScore ?? 70, weight: 0.1, detail: ds ? `District moves ${Math.round(Math.min(ds.arrivalShare, 1.5) * 100)}% of the crowd (cars, transit, walk-up)` : 'No district' },
    { key: 'steep', label: 'Steepness', score: steep, weight: 0.02, detail: tiersDetail(layout, (t) => `${Math.round(t.meanRakeDeg)}°`) },
  ], { pillar: 'comfort', map: fx.bonus });
  return { ...r, coveredShare, egressMinutes, sqftPerPatron: conc };
}

function tiersDetail(layout: BowlLayout, f: (t: BowlLayout['tiers'][number]) => string): string {
  return layout.tiers.map((t) => `T${t.index + 1} ${f(t)}`).join(' · ');
}
