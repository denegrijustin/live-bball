import type { BowlLayout } from '../bowl';
import { clamp, clamp100, interp, type Curve } from '../curves';
import { perimeter } from '../geometry';
import type { SportConfig } from '../sports';
import type { DistrictStats } from '../district';
import type { TechEffects } from '../tech';
import type { StadiumDesign } from '../types';
import { combine, fmt1, fmtInt, type PillarResult } from './common';

export const PROXIMITY_CURVE: Curve = [[150, 100], [250, 75], [350, 45], [450, 20], [550, 5]];
/** Videoboard square feet per 1,000 fans. */
export const BOARD_AREA_CURVE: Curve = [[50, 40], [100, 70], [200, 95], [300, 100]];
export const STANDING_CURVE: Curve = [[0, 30], [2, 60], [4, 85], [6, 100]];

export interface EntertainmentResult extends PillarResult {
  noiseScore: number;
  peakDb: number;
  enclosure: number;
}

export interface EntertainmentInputs {
  meanDistanceFt: number;
  coveredShare: number;
  meanOverhangObstruction: number;
  fillRate: number;
}

/**
 * Crowd noise: enclosure (how much of the ring is walled with seats, weighted by height), steepness, proximity and
 * how much of the crowd sits under a roof/overhang that reflects sound, all scaled by how full the place is.
 */
export function crowdNoise(layout: BowlLayout, inp: EntertainmentInputs, roofTrap: number): { score: number; enclosure: number } {
  let walled = 0;
  let possible = 0;
  let rake = 0;
  for (const t of layout.tiers) {
    const h = t.topY - t.frontFloorY + 10;
    walled += t.coveredLength * h;
    possible += perimeter(layout.front, (t.frontOffset + t.backOffset) / 2) * h;
    rake += t.meanRakeDeg * (t.capacity / Math.max(layout.capacity, 1));
  }
  const enclosure = possible > 0 ? walled / possible : 0;
  const steep = clamp(rake / 34, 0, 1);
  const prox = interp(PROXIMITY_CURVE, inp.meanDistanceFt) / 100;
  const trap = clamp(Math.max(inp.coveredShare, roofTrap), 0, 1);
  const raw = 0.35 * enclosure + 0.2 * steep + 0.3 * prox + 0.15 * trap;
  return { score: clamp100(100 * raw * Math.pow(clamp(inp.fillRate, 0, 1), 1.3) + 8 * trap), enclosure };
}

export function scoreEntertainment(
  d: StadiumDesign, layout: BowlLayout, sport: SportConfig, inp: EntertainmentInputs, fx: TechEffects = {}, ds?: DistrictStats,
): EntertainmentResult {
  const tailgateAcres = ds?.tailgateAcres ?? 0;
  const roofTrap = Math.max(d.roof.type === 'fixed' ? 1 : d.roof.type === 'open' ? 0 : 0.5, d.typology === 'sunken' ? 0.35 : 0);
  const fill = Math.max(inp.fillRate, fx.fillFloor ?? 0);
  const noise = crowdNoise(layout, { ...inp, fillRate: fill }, roofTrap);
  const peakDb = 88 + 0.32 * noise.score;

  const area = d.entertainment.boards.reduce((s, b) => s + b.areaSqFt, 0) * (fx.boardAreaMult ?? 1);
  const perK = area / Math.max(layout.capacity / 1000, 1);
  const boards = interp(BOARD_AREA_CURVE, perK) * (fx.boardsIgnoreOverhang ? 1 : 1 - 0.6 * inp.meanOverhangObstruction);

  const audio = clamp100(d.entertainment.audioQuality * 10 + inp.coveredShare * 10);
  const social = clamp100(interp(STANDING_CURVE, d.entertainment.standingSpaces) + (d.concourses.openToBowl ? 15 : 0) + (ds?.socialBonus ?? 0));
  const tradition = clamp100(sport.traditionBySite[d.site.type] - 10 + Math.min(22, tailgateAcres * 0.9));

  const rest = 1 - sport.noiseWeight;
  const r = combine([
    { key: 'noise', label: 'Crowd noise', score: noise.score, weight: sport.noiseWeight, detail: `Peak ~${Math.round(peakDb)} dB · ${fmt1(noise.enclosure * 100)}% enclosed · ${fmt1(fill * 100)}% full` },
    { key: 'boards', label: 'Videoboards', score: boards, weight: rest * 0.38, detail: `${fmtInt(area)} sq ft of boards (${Math.round(perK)} per 1,000 fans)` },
    { key: 'audio', label: 'Audio', score: audio, weight: rest * 0.15, detail: `Standard distributed system` },
    { key: 'social', label: 'Social & standing', score: social, weight: rest * 0.24, detail: `${d.entertainment.standingSpaces} standing decks${ds && ds.counts['fan-zone'] ? `, ${ds.counts['fan-zone']} fan zone(s)` : ''}` },
    { key: 'tradition', label: 'Traditions & tailgating', score: tradition, weight: rest * 0.23, detail: `${fmt1(tailgateAcres)} acres of tailgating` },
  ], { pillar: 'entertainment', map: fx.bonus });
  return { ...r, noiseScore: noise.score, peakDb, enclosure: noise.enclosure };
}
