import type { SportConfig } from './index';

/** Pro football: 360 x 160 ft field (incl. end zones), 60-80k seats, premium-heavy. */
export const NFL: SportConfig = {
  id: 'nfl',
  name: 'Pro Football (NFL)',
  available: true,
  playHalfLength: 180,
  playHalfWidth: 80,
  actionCentre: { x: 0, y: 0 },
  ballFlightFt: 75,
  capacity: { min: 60000, max: 80000 },
  minSidelineClearance: 30,
  minEndClearance: 25,
  sidelineCrowd: { heightFt: 6.5, fromFt: 6, toFt: 30 },
  distanceCurve: [[120, 100], [200, 92], [280, 78], [360, 60], [440, 40], [520, 22], [620, 5]],
  verticalCurve: [[0, 40], [5, 62], [12, 92], [16, 100], [32, 100], [40, 85], [50, 60]],
  endViewPenalty: 38,
  sightWeights: { distance: 0.35, vertical: 0.15, horizontal: 0.2, cvalue: 0.3 },
  eventsPerSeason: 10,
  demand: { small: 60000, mid: 69000, marquee: 79000 },
  ticket: { small: 95, mid: 125, marquee: 165 },
  budget: { small: 1.1e9, mid: 1.6e9, marquee: 2.3e9 },
  baseCost: 220e6,
  noiseWeight: 0.35,
  traditionBySite: { urban: 55, campus: 70, suburban: 90, waterfront: 72 },
  orientation: { preferredDeg: 0, strength: 1 },
};
