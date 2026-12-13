import type { BowlLayout } from '../bowl';
import { clamp100, interp, type Curve } from '../curves';
import { CLIMATES, SITE_TYPES } from '../site';
import type { SportConfig } from '../sports';
import type { DistrictStats } from '../district';
import { heritageScore } from '../existing';
import type { TechEffects } from '../tech';
import type { CityCharacter, FacadeMaterial, Piece, SiteType, StadiumDesign } from '../types';
import { combine, fmt1, fmtInt, type PillarResult } from './common';

/** How well a facade material suits the city's character (0-100). */
export const MATERIAL_FIT: Record<CityCharacter, Record<FacadeMaterial, number>> = {
  historic: { brick: 100, stone: 95, timber: 60, steel: 50, glass: 45 },
  modern: { glass: 100, steel: 90, stone: 65, timber: 60, brick: 45 },
  industrial: { steel: 100, brick: 92, glass: 60, stone: 55, timber: 50 },
  rustic: { timber: 100, stone: 92, brick: 65, steel: 55, glass: 45 },
  coastal: { glass: 92, timber: 90, steel: 70, stone: 65, brick: 55 },
};

/** Footprint / lot area -> score. Dense sites reward efficient use; open sites reward leaving room. */
export const SITE_FIT_CURVE: Record<SiteType, Curve> = {
  urban: [[0.25, 55], [0.45, 85], [0.6, 100], [0.8, 95], [0.95, 80]],
  campus: [[0.2, 70], [0.35, 95], [0.5, 100], [0.7, 85], [0.9, 65]],
  suburban: [[0.08, 80], [0.18, 100], [0.3, 90], [0.5, 70], [0.8, 50]],
  waterfront: [[0.25, 70], [0.45, 95], [0.6, 100], [0.8, 85], [0.95, 70]],
};

/** Total cost per seat ($) -> structural efficiency. */
export const COST_PER_SEAT_CURVE: Curve = [[14000, 100], [18000, 88], [22000, 72], [28000, 52], [36000, 25], [50000, 5]];

export interface DesignResult extends PillarResult {
  footprintRatio: number;
  costPerSeat: number;
  coherenceNotes: string[];
}

const MIRROR: [Piece, Piece][] = [['N', 'S'], ['NE', 'SE'], ['NW', 'SW']];

export function bowlCoherence(layout: BowlLayout): { score: number; notes: string[] } {
  let s = 100;
  const notes: string[] = [];
  layout.tiers.forEach((t, k) => {
    for (const [p, q] of MIRROR) {
      if (t.tier.coverage[p] !== t.tier.coverage[q]) {
        s -= p === 'N' ? 14 : 6;
        notes.push(`${t.tier.name}: ${p} and ${q} don't match`);
      }
    }
    const prev = layout.tiers[k - 1];
    if (prev) {
      if (t.tier.rows > prev.tier.rows * 1.5) {
        s -= 8;
        notes.push(`${t.tier.name} towers over the tier below`);
      }
      if (t.meanRakeDeg + 1 < prev.meanRakeDeg) {
        s -= 10;
        notes.push(`${t.tier.name} is shallower than the tier below`);
      }
      if (t.tier.overhangFt > 45 && t.tier.support === 'cantilever') {
        s -= 6;
        notes.push(`${t.tier.name}'s ${t.tier.overhangFt} ft cantilever is heroic engineering`);
      }
    }
  });
  if (layout.tiers.length >= 4 && layout.capacity < 60000) {
    s -= 10;
    notes.push('Four tiers is a lot of building for this crowd');
  }
  return { score: clamp100(s), notes };
}

export function orientationScore(d: StadiumDesign, sport: SportConfig): number {
  if (d.roof.type === 'fixed') return 100;
  const delta = ((d.site.orientationDeg - sport.orientation.preferredDeg) * Math.PI) / 180;
  const sun = CLIMATES[d.site.climate].sun;
  return clamp100(100 - 70 * Math.sin(delta) ** 2 * sport.orientation.strength * (0.5 + 0.5 * sun));
}

export function scoreDesign(
  d: StadiumDesign, layout: BowlLayout, sport: SportConfig, totalCost: number, fx: TechEffects = {}, ds?: DistrictStats,
): DesignResult {
  const material = MATERIAL_FIT[d.site.character][d.exterior.facade];
  const R = layout.front.R0 + layout.outerOffset;
  const footprint = 4 * layout.footprintHalfLength * layout.footprintHalfWidth - (4 - Math.PI) * R * R;
  const footprintRatio = footprint / (d.site.lotLengthFt * d.site.lotWidthFt);
  // A sunken bowl sits lower in its neighbourhood: a big plus in dense or historic settings.
  const sunkenBonus = d.typology === 'sunken' ? (d.site.type === 'urban' || d.site.character === 'historic' ? 10 : 4) : 0;
  const siteFit = clamp100(interp(SITE_FIT_CURVE[d.site.type], footprintRatio) + sunkenBonus);
  const costPerSeat = totalCost / Math.max(layout.capacity, 1);
  const structure = interp(COST_PER_SEAT_CURVE, costPerSeat);
  const coh = bowlCoherence(layout);
  const orient = orientationScore(d, sport);
  const heritage = heritageScore(d, layout.heightFt);
  const r = combine([
    ...(heritage ? [{ key: 'heritage', label: 'Heritage & soul', score: heritage.score, weight: 0.15, detail: heritage.lost.length ? `Lost: ${heritage.lost.join('; ')}` : `Kept all ${heritage.kept.length} signature traits` }] : []),
    { key: 'materials', label: 'Identity & materials', score: material, weight: 0.22, detail: `${d.exterior.facade} in a ${d.site.character} city` },
    { key: 'site', label: 'Site fit', score: siteFit, weight: 0.18, detail: `Footprint uses ${fmt1(footprintRatio * 100)}% of the ${SITE_TYPES[d.site.type].label.toLowerCase()}` },
    { key: 'structure', label: 'Structural efficiency', score: structure, weight: 0.22, detail: `$${fmtInt(costPerSeat)} per seat` },
    { key: 'coherence', label: 'Bowl coherence', score: coh.score, weight: 0.18, detail: coh.notes[0] ?? 'Clean, consistent bowl' },
    { key: 'district', label: 'District life', score: ds?.lifeScore ?? 50, weight: 0.1, detail: ds ? `${Math.round(ds.acres['mixed-use'])} ac mixed-use, ${Math.round(ds.acres.parking)} ac parking` : 'No district' },
    { key: 'orientation', label: 'Orientation', score: orient, weight: 0.1, detail: `Field axis ${d.site.orientationDeg}° from north-south` },
  ], { pillar: 'design', map: fx.bonus });
  return { ...r, footprintRatio, costPerSeat, coherenceNotes: coh.notes };
}
