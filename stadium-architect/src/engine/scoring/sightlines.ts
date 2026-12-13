import type { BowlLayout } from '../bowl';
import type { SeatMetrics } from '../sightlines';
import { combine, fmt1, fmtInt, type PillarResult } from './common';

export const GREAT_SEAT = 80;
export const POOR_SEAT = 50;
export const OBSTRUCTED = 0.35;

export interface TierSightStats {
  tier: number;
  name: string;
  seats: number;
  mean: number;
  meanCValueIn: number;
  minCValueIn: number;
  maxDistanceFt: number;
  obstructedSeats: number;
}

export interface SightlineResult extends PillarResult {
  mean: number;
  greatShare: number;
  poorShare: number;
  obstructedSeats: number;
  obstructedBy: Record<'overhang' | 'columns' | 'bench' | 'rail', number>;
  tiers: TierSightStats[];
}

/**
 * SIGHTLINES = 0.85 x seat-weighted mean seat score + 0.15 x (share of seats scoring 80+ x 100).
 * Each seat score = weighted distance / vertical / horizontal / C-value scores x (1 - 0.7 x obstruction).
 */
export function scoreSightlines(layout: BowlLayout, seats: SeatMetrics[]): SightlineResult {
  let total = 0;
  let sum = 0;
  let great = 0;
  let poor = 0;
  let obstructed = 0;
  const obstructedBy = { overhang: 0, columns: 0, bench: 0, rail: 0 };
  const tiers: TierSightStats[] = layout.tiers.map((t) => ({
    tier: t.index, name: t.tier.name, seats: 0, mean: 0, meanCValueIn: 0, minCValueIn: Infinity, maxDistanceFt: 0, obstructedSeats: 0,
  }));
  for (const cell of layout.cells) {
    const m = seats[cell.id];
    const w = cell.seats;
    total += w;
    sum += m.score * w;
    if (m.score >= GREAT_SEAT) great += w;
    if (m.score < POOR_SEAT) poor += w;
    const ts = tiers[cell.tier];
    ts.seats += w;
    ts.mean += m.score * w;
    ts.meanCValueIn += m.cValueIn * w;
    ts.minCValueIn = Math.min(ts.minCValueIn, m.cValueIn);
    ts.maxDistanceFt = Math.max(ts.maxDistanceFt, m.distanceFt);
    if (m.obstruction >= OBSTRUCTED && m.obstructionKind !== 'none') {
      obstructed += w;
      ts.obstructedSeats += w;
      obstructedBy[m.obstructionKind] += w;
    }
  }
  for (const ts of tiers) {
    if (ts.seats > 0) {
      ts.mean /= ts.seats;
      ts.meanCValueIn /= ts.seats;
    }
    if (!Number.isFinite(ts.minCValueIn)) ts.minCValueIn = 0;
  }
  const mean = total > 0 ? sum / total : 0;
  const greatShare = total > 0 ? great / total : 0;
  const poorShare = total > 0 ? poor / total : 0;
  const r = combine([
    { key: 'mean', label: 'Average seat', score: mean, weight: 0.85, detail: `Seat-weighted mean of ${fmtInt(total)} seats` },
    { key: 'great', label: 'Great seats', score: greatShare * 100, weight: 0.15, detail: `${fmt1(greatShare * 100)}% of seats score ${GREAT_SEAT}+` },
  ]);
  return { ...r, mean, greatShare, poorShare, obstructedSeats: obstructed, obstructedBy, tiers };
}
