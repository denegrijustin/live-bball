import type { SportId } from '../types';
import type { Curve } from '../curves';

/**
 * Everything that makes one sport score differently from another lives here.
 * The geometry and scoring engines are shared; they only read this config.
 */
export interface SportConfig {
  id: SportId;
  name: string;
  available: boolean;
  /** Half-extents (ft) of the area of play the stands wrap: x = long axis, y = short axis. */
  playHalfLength: number;
  playHalfWidth: number;
  /** Where the eye is drawn: the centre of the action (ft from field centre, plan coords). */
  actionCentre: { x: number; y: number };
  /** Height (ft) of the ball at the top of its flight (punts, pop-ups, pucks off glass). */
  ballFlightFt: number;
  capacity: { min: number; max: number };
  /** Minimum clearances (ft) from the playing area to the stands. */
  minSidelineClearance: number;
  minEndClearance: number;
  /** People standing between the field and the front rows (team benches). Null for none. */
  sidelineCrowd: { heightFt: number; fromFt: number; toFt: number } | null;
  /** Distance (ft, 3D) from eye to action centre -> 0-100. */
  distanceCurve: Curve;
  /** Depression angle (deg) from eye to nearest point of play -> 0-100. */
  verticalCurve: Curve;
  /** Penalty (points) for looking along the long axis: score = 100 - k * sin^2(phi). */
  endViewPenalty: number;
  /** Weights of the four per-seat sightline components. */
  sightWeights: { distance: number; vertical: number; horizontal: number; cvalue: number };
  /** Event days per season, used for revenue. */
  eventsPerSeason: number;
  /** Market demand (fans per event) by market level. */
  demand: { small: number; mid: number; marquee: number };
  /** Average ticket price by market level ($). */
  ticket: { small: number; mid: number; marquee: number };
  /** Base budget by market level ($). */
  budget: { small: number; mid: number; marquee: number };
  /** Fixed cost of field, foundations and systems ($). */
  baseCost: number;
  /** How much home crowd noise matters to the entertainment pillar (0-1 weight inside the pillar). */
  noiseWeight: number;
  /** Tradition score (0-100) by site type. */
  traditionBySite: Record<'urban' | 'campus' | 'suburban' | 'waterfront', number>;
  /** Long axis orientation preference for open-air venues: preferred bearing (deg) and strength (0-1). */
  orientation: { preferredDeg: number; strength: number };
}

import { NFL } from './nfl';

/** Phase 2 adds CFB, MLB and NHL; until then they are listed but locked. */
const LOCKED = (id: SportId, name: string): SportConfig => ({ ...NFL, id, name, available: false });

export const SPORTS: Record<SportId, SportConfig> = {
  nfl: NFL,
  cfb: LOCKED('cfb', 'College Football'),
  mlb: LOCKED('mlb', 'Baseball (MLB)'),
  nhl: LOCKED('nhl', 'Hockey (NHL)'),
};

export function sportConfig(id: SportId): SportConfig {
  return SPORTS[id];
}
