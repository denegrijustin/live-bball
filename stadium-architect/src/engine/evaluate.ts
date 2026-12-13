import { buildBowl, type BowlLayout } from './bowl';
import { districtStats, type DistrictStats } from './district';
import { estimateCost, estimateEconomics, type CostBreakdown, type Economics } from './cost';
import { analyseSightlines, type SeatMetrics } from './sightlines';
import { sportConfig, type SportConfig } from './sports';
import { scoreComfort, type ComfortResult } from './scoring/comfort';
import { scoreDesign, type DesignResult } from './scoring/design';
import { scoreEntertainment, type EntertainmentResult } from './scoring/entertainment';
import { overallScore, type OverallResult, type PillarScores } from './scoring/overall';
import { scoreSightlines, type SightlineResult } from './scoring/sightlines';
import { techEffects, type TechEffects } from './tech';
import type { Philosophy, StadiumDesign } from './types';
import { maxRakeFor } from './normalize';

export interface Evaluation {
  design: StadiumDesign;
  sport: SportConfig;
  fx: TechEffects;
  district: DistrictStats;
  layout: BowlLayout;
  seats: SeatMetrics[];
  /** Per cell: 1 if the seat sits under an upper tier (shaded / covered). */
  covered: Uint8Array;
  capacity: number;
  pillars: {
    design: DesignResult;
    comfort: ComfortResult;
    sightlines: SightlineResult;
    entertainment: EntertainmentResult;
  };
  cost: CostBreakdown;
  economics: Economics;
  meanDistanceFt: number;
}

/** Everything except the overall score, which depends on the player's weighting philosophy. */
export function evaluate(design: StadiumDesign): Evaluation {
  const sport = sportConfig(design.sport);
  const fx = techEffects(design.tech);
  const layout = buildBowl(design.bowl, sport, maxRakeFor(design));
  const seats = analyseSightlines(layout, sport, fx);

  const covered = new Uint8Array(layout.cells.length);
  let coveredSeats = 0;
  let distSum = 0;
  let overhangSum = 0;
  for (const cell of layout.cells) {
    const above = layout.tiers[cell.tier + 1];
    if (above && above.tier.coverage[cell.piece] && above.frontOffset < cell.eyeOffset) {
      covered[cell.id] = 1;
      coveredSeats += cell.seats;
    }
    const m = seats[cell.id];
    distSum += m.distanceFt * cell.seats;
    if (m.obstructionKind === 'overhang') overhangSum += m.obstruction * cell.seats;
  }
  const cap = Math.max(layout.capacity, 1);
  const meanDistanceFt = distSum / cap;

  const sightlines = scoreSightlines(layout, seats);
  const district = districtStats(design.district, design.site.type, layout.capacity);
  const comfort = scoreComfort(design, layout, coveredSeats, fx, district);
  const cost = estimateCost(design, layout, sport, district.cost);
  const economics = estimateEconomics(design, sport, layout.capacity, sightlines.score, comfort.score, cost.total, district.annualRevenue);
  const entertainment = scoreEntertainment(design, layout, sport, {
    meanDistanceFt, coveredShare: comfort.coveredShare, meanOverhangObstruction: overhangSum / cap, fillRate: economics.fillRate,
  }, fx, district);
  const designPillar = scoreDesign(design, layout, sport, cost.total, fx, district);

  return {
    design, sport, fx, district, layout, seats, covered, capacity: layout.capacity,
    pillars: { design: designPillar, comfort, sightlines, entertainment },
    cost, economics, meanDistanceFt,
  };
}

export function pillarScores(ev: Evaluation): PillarScores {
  return {
    design: ev.pillars.design.score,
    comfort: ev.pillars.comfort.score,
    sightlines: ev.pillars.sightlines.score,
    entertainment: ev.pillars.entertainment.score,
  };
}

export function overallFor(ev: Evaluation, philosophy: Philosophy): OverallResult {
  return overallScore(pillarScores(ev), ev.economics.revenueIndex, philosophy, ev.capacity, ev.sport.capacity, ev.cost.total, ev.design.budget);
}

export interface ScoreDelta {
  design: number;
  comfort: number;
  sightlines: number;
  entertainment: number;
  overall: number;
  cost: number;
  capacity: number;
}

export function deltaBetween(a: Evaluation, b: Evaluation, philosophy: Philosophy): ScoreDelta {
  const pa = pillarScores(a);
  const pb = pillarScores(b);
  return {
    design: pb.design - pa.design,
    comfort: pb.comfort - pa.comfort,
    sightlines: pb.sightlines - pa.sightlines,
    entertainment: pb.entertainment - pa.entertainment,
    overall: overallFor(b, philosophy).score - overallFor(a, philosophy).score,
    cost: b.cost.total - a.cost.total,
    capacity: b.capacity - a.capacity,
  };
}
