import { clamp100 } from '../curves';
import type { Philosophy } from '../types';

export interface PhilosophyInfo {
  id: Philosophy;
  name: string;
  blurb: string;
  weights: { design: number; comfort: number; sightlines: number; entertainment: number; revenue: number };
}

export const PHILOSOPHIES: Record<Philosophy, PhilosophyInfo> = {
  balanced: { id: 'balanced', name: 'Balanced', blurb: 'Every pillar counts the same.', weights: { design: 0.25, comfort: 0.25, sightlines: 0.25, entertainment: 0.25, revenue: 0 } },
  purist: { id: 'purist', name: 'Purist', blurb: 'It is about watching the game.', weights: { design: 0.15, comfort: 0.2, sightlines: 0.5, entertainment: 0.15, revenue: 0 } },
  fan: { id: 'fan', name: 'Fan Experience', blurb: 'Comfort and a great day out.', weights: { design: 0.15, comfort: 0.3, sightlines: 0.2, entertainment: 0.35, revenue: 0 } },
  revenue: { id: 'revenue', name: 'Revenue Machine', blurb: 'The building has to pay for itself.', weights: { design: 0.15, comfort: 0.2, sightlines: 0.15, entertainment: 0.2, revenue: 0.3 } },
};

export interface PillarScores { design: number; comfort: number; sightlines: number; entertainment: number }

export interface Penalty { label: string; points: number }

export interface OverallResult {
  score: number;
  blend: number;
  penalties: Penalty[];
  grade: string;
  stars: number;
}

export function capacityPenalty(capacity: number, range: { min: number; max: number }): number {
  const width = range.max - range.min;
  const dev = capacity < range.min ? range.min - capacity : capacity > range.max ? capacity - range.max : 0;
  return Math.min(15, (30 * dev) / width);
}

export function budgetPenalty(cost: number, budget: number | null): number {
  if (budget === null || cost <= budget) return 0;
  return Math.min(20, 60 * ((cost - budget) / budget));
}

export function gradeFor(score: number): { grade: string; stars: number } {
  const grades: [number, string][] = [[93, 'A+'], [88, 'A'], [83, 'A-'], [78, 'B+'], [73, 'B'], [68, 'B-'], [63, 'C+'], [58, 'C'], [53, 'C-'], [45, 'D'], [0, 'F']];
  const grade = grades.find(([t]) => score >= t)?.[1] ?? 'F';
  const stars = Math.max(0.5, Math.min(5, Math.round((score / 20) * 2) / 2));
  return { grade, stars };
}

/**
 * OVERALL = sum(weight x pillar) + revenue weight x revenue index, minus brief penalties
 * (capacity outside the sport's range: up to 15 points; over budget: 60 points per 100% over, up to 20).
 */
export function overallScore(
  p: PillarScores, revenueIndex: number, philosophy: Philosophy, capacity: number,
  range: { min: number; max: number }, cost: number, budget: number | null,
): OverallResult {
  const w = PHILOSOPHIES[philosophy].weights;
  const blend = w.design * p.design + w.comfort * p.comfort + w.sightlines * p.sightlines
    + w.entertainment * p.entertainment + w.revenue * revenueIndex;
  const penalties: Penalty[] = [];
  const cp = capacityPenalty(capacity, range);
  if (cp > 0) penalties.push({ label: capacity < range.min ? 'Below capacity brief' : 'Above capacity brief', points: cp });
  const bp = budgetPenalty(cost, budget);
  if (bp > 0) penalties.push({ label: 'Over budget', points: bp });
  const score = clamp100(blend - penalties.reduce((s, x) => s + x.points, 0));
  return { score, blend, penalties, ...gradeFor(score) };
}
