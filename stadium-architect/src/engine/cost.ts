import type { BowlLayout } from './bowl';
import { SITE_TYPES } from './site';
import type { SportConfig } from './sports';
import { RENOVATION_SHARE, unchangedTiers } from './existing';
import { techCost, techEffects } from './tech';
import type { FacadeMaterial, StadiumDesign } from './types';

/** Structure + seat cost per seat, by tier index ($). Higher tiers need more frame per seat. */
export const SEAT_COST_BY_TIER = [9500, 14000, 18000, 22000];
/** Facade cost per square foot of exterior wall ($). */
export const FACADE_COST: Record<FacadeMaterial, number> = { brick: 95, glass: 170, steel: 120, timber: 135, stone: 180 };
/** Concourse fit-out per square foot ($). */
export const CONCOURSE_COST_SQFT = 380;
/** Cantilever premium: $ per foot of tier edge per (overhang ft)^1.5. Columns cost 30% of that. */
export const CANTILEVER_RATE = 130;

export interface CostLine { label: string; amount: number }
export interface CostBreakdown { total: number; lines: CostLine[] }

export function estimateCost(d: StadiumDesign, layout: BowlLayout, sport: SportConfig, districtCost = 0): CostBreakdown {
  const lines: CostLine[] = [];
  lines.push({ label: 'Field, foundations & systems', amount: sport.baseCost });
  const reno = d.existing !== null;
  lines.push({ label: reno ? 'Site works (developed site)' : 'Site preparation', amount: SITE_TYPES[d.site.type].sitePrepCost * (reno ? 0.3 : 1) });
  const kept = unchangedTiers(d);

  const fx = techEffects(d.tech);
  let seats = 0;
  let frame = 0;
  let concourse = 0;
  for (const t of layout.tiers) {
    const tier = t.tier;
    const roomy = 1 + ((tier.seatWidthIn - 18) / 6) * 0.12 + ((tier.rowDepthIn - 30) / 10) * 0.12;
    const optimized = tier.rakeMode === 'optimized' ? 1.04 : 1;
    const keep = kept[t.index] ? RENOVATION_SHARE : 1;
    seats += t.capacity * (SEAT_COST_BY_TIER[t.index] ?? 24000) * roomy * optimized * (fx.seatCostMult ?? 1) * keep;
    if (t.index > 0 && tier.overhangFt > 0 && !kept[t.index]) {
      const support = (tier.support === 'columns' ? 0.3 : 1) * (fx.cantileverCostMult ?? 1);
      frame += t.coveredLength * Math.pow(tier.overhangFt, 1.5) * CANTILEVER_RATE * support;
    }
    // Raising a tier (suites / concourse levels between decks) costs structure.
    if (t.index > 0 && !kept[t.index]) frame += t.coveredLength * tier.levelGapFt * 900;
    concourse += t.coveredLength * tier.concourseWidthFt * CONCOURSE_COST_SQFT;
  }
  lines.push({ label: 'Seating bowl', amount: seats });
  lines.push({ label: 'Cantilevers & upper structure', amount: frame });
  lines.push({ label: 'Concourses', amount: concourse });

  const outerPerimeter = 4 * (layout.front.A0 - layout.front.R0) + 4 * (layout.front.B0 - layout.front.R0)
    + 2 * Math.PI * (layout.front.R0 + layout.outerOffset);
  const meanFacadeH = Object.values(layout.facadeHeight).reduce((s, h) => s + h, 0) / 8;
  const facadeKept = reno && d.existing!.baseline.facade === d.exterior.facade ? 0.25 : 1;
  lines.push({ label: `Facade (${d.exterior.facade}${facadeKept < 1 ? ', restored' : ''})`, amount: outerPerimeter * meanFacadeH * FACADE_COST[d.exterior.facade] * facadeKept });

  if (d.typology === 'sunken') {
    // Excavation, shoring and drainage: ~$3 per cubic foot, more on tight urban lots.
    const area = 4 * layout.footprintHalfLength * layout.footprintHalfWidth;
    const dug = reno && d.existing!.signatures.some((s) => s.kind === 'sunken') ? 0.2 : 1;
    lines.push({ label: `Excavation (${d.sunkenDepthFt} ft deep)`, amount: area * d.sunkenDepthFt * (d.site.type === 'urban' ? 4.5 : 3) * dug });
  }
  if (districtCost > 0) lines.push({ label: 'District development', amount: districtCost });
  const tc = techCost(d, layout.capacity);
  if (tc > 0) lines.push({ label: `Technology (${d.tech.length})`, amount: tc });
  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { total, lines };
}

export interface Economics {
  demand: number;
  attendance: number;
  fillRate: number;
  ticketPrice: number;
  annualRevenue: number;
  /** 0-100: how well the building pays for itself (25-year revenue vs cost). */
  revenueIndex: number;
}

/**
 * Attendance and revenue. Demand rises with how good the seats and comfort are; overbuilding past demand leaves
 * empty seats (which also quietens the crowd).
 */
export function estimateEconomics(
  d: StadiumDesign, sport: SportConfig, capacity: number, sightlines: number, comfort: number, cost: number,
  districtRevenue = 0,
): Economics {
  const quality = (sightlines + comfort) / 200;
  const demand = Math.round(sport.demand[d.level] * (0.78 + 0.44 * quality));
  const attendance = Math.min(capacity, demand);
  const fillRate = capacity > 0 ? attendance / capacity : 0;
  const ticketPrice = sport.ticket[d.level] * (0.7 + 0.6 * quality);
  const perCapSpend = 32;
  const annualRevenue = attendance * (ticketPrice + perCapSpend) * sport.eventsPerSeason + districtRevenue;
  const payback = cost > 0 ? (annualRevenue * 25) / cost : 0;
  const revenueIndex = Math.max(0, Math.min(100, payback * 55));
  return { demand, attendance, fillRate, ticketPrice, annualRevenue, revenueIndex };
}
