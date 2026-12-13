import { type BowlLayout, type Cell, COLUMN_RADIUS_FT, RAIL_HEIGHT_FT, type TierLayout } from './bowl';
import { DEG, clamp, interp, type Curve } from './curves';
import { distPointSegment, distToRect, pointAt, PIECE_KIND } from './geometry';
import type { SportConfig } from './sports';
import type { TechEffects } from './tech';

export type ObstructionKind = 'none' | 'overhang' | 'columns' | 'bench' | 'rail';

export interface SeatMetrics {
  score: number;
  /** 3D distance from the eye to the centre of the action (ft). */
  distanceFt: number;
  distanceScore: number;
  /** Depression angle from the eye down to the nearest point of play (deg). */
  verticalDeg: number;
  verticalScore: number;
  /** Angle between the line of sight to the action and the sideline normal (deg). 0 = square on the 50. */
  horizontalDeg: number;
  horizontalScore: number;
  /** C-value (in): how far the sightline to the nearest point of play clears the eye of the row in front. */
  cValueIn: number;
  cValueScore: number;
  /** 0 = clear, 1 = fully obstructed. */
  obstruction: number;
  obstructionKind: ObstructionKind;
}

/** C-value (inches) -> 0-100. 60 mm (2.4 in) is the guidance minimum, 90 mm good, 120 mm excellent. */
export const C_VALUE_CURVE: Curve = [[-3, 0], [0, 22], [1.2, 42], [2.4, 65], [3.5, 86], [4.7, 100]];
/** How strongly an obstruction drags a seat's score down. */
export const OBSTRUCTION_WEIGHT = 0.7;

/**
 * C-value for a seat given the eye of the row in front, both measured relative to the focus point (the nearest point
 * of play, at field level). d = horizontal distance eye -> focus, h = eye height above the focus,
 * T = how much closer (horizontally) the row in front is, N = how much lower its eye is.
 * The sightline from the focus through our eye passes the row in front at height h (d - T) / d; the clearance over
 * their eye is C = h (d - T) / d - (h - N) = N - h T / d.
 */
export function cValue(d: number, h: number, T: number, N: number): number {
  return N - (h * T) / Math.max(d, 1e-6);
}

/** Clearance (ft) of the sightline to the focus over a rail at horizontal distance dRail and height railTop. */
export function railClearance(d: number, h: number, dRail: number, railTop: number): number {
  return (h * dRail) / Math.max(d, 1e-6) - railTop;
}

/**
 * Overhang obstruction: how much of the vertical view an upper tier's front edge cuts off.
 * alphaMax = elevation angle to the soffit edge; alphaNeed = angle to the top of ball flight over the action;
 * alphaFar = angle (negative) down to the far side of play. 0 = sees everything, 1 = cannot see the far side.
 */
export function overhangObstruction(alphaMax: number, alphaNeed: number, alphaFar: number): number {
  if (alphaMax >= alphaNeed) return 0;
  return clamp((alphaNeed - alphaMax) / Math.max(alphaNeed - alphaFar, 1e-6), 0, 1);
}

export function seatScore(
  sport: SportConfig, distanceScore: number, verticalScore: number, horizontalScore: number, cValueScore: number,
  obstruction: number,
): number {
  const w = sport.sightWeights;
  const base = w.distance * distanceScore + w.vertical * verticalScore + w.horizontal * horizontalScore + w.cvalue * cValueScore;
  return clamp(base * (1 - OBSTRUCTION_WEIGHT * obstruction), 0, 100);
}

/** Compute sightline metrics for every cell of a bowl layout. */
export function analyseSightlines(layout: BowlLayout, sport: SportConfig, fx: TechEffects = {}): SeatMetrics[] {
  const a = sport.playHalfLength;
  const b = sport.playHalfWidth;
  const { x: cx, y: cy } = sport.actionCentre;
  const out: SeatMetrics[] = new Array(layout.cells.length);
  for (const cell of layout.cells) out[cell.id] = analyseCell(layout, sport, cell, a, b, cx, cy, fx);
  return out;
}

/** Columns of the tier above that stand within the seat's tier, for obstruction rays. */
function columnsAbove(layout: BowlLayout, tierIndex: number): TierLayout | undefined {
  return layout.tiers[tierIndex + 1];
}

export function analyseCell(
  layout: BowlLayout, sport: SportConfig, cell: Cell, a: number, b: number, cx: number, cy: number,
  fx: TechEffects = {},
): SeatMetrics {
  const tier = layout.tiers[cell.tier];
  const rowP = tier.rows[cell.row];
  const h = cell.eyeY;
  const dN = Math.max(distToRect(cell.x, cell.y, a, b), 1);
  const planToCentre = Math.hypot(cell.x - cx, cell.y - cy);

  // Distance.
  const distanceFt = Math.hypot(planToCentre, h);
  const distanceScore = Math.min(100, interp(sport.distanceCurve, distanceFt) + (fx.distanceBonus ?? 0));

  // Vertical viewing angle.
  const verticalDeg = Math.atan2(h, dN) / DEG;
  const verticalScore = interp(sport.verticalCurve, verticalDeg);

  // Horizontal viewing angle (relative to looking straight across the field).
  const sinPhi = planToCentre > 0 ? Math.abs(cx - cell.x) / planToCentre : 0;
  const horizontalDeg = Math.asin(clamp(sinPhi, 0, 1)) / DEG;
  const horizontalScore = clamp(100 - sport.endViewPenalty * sinPhi * sinPhi, 0, 100);

  // C-value against the row in front, or clearance over the front rail for a first row.
  let cFt: number;
  let railBlocked = false;
  if (cell.row > 0) {
    const ahead = tier.rows[cell.row - 1];
    const pAhead = pointAt(layout.front, cell.piece, cell.tMid, ahead.eyeOffset);
    const dAhead = distToRect(pAhead.x, pAhead.y, a, b);
    cFt = cValue(dN, h, dN - dAhead, h - ahead.eyeY);
  } else {
    const pRail = pointAt(layout.front, cell.piece, cell.tMid, rowP.frontOffset);
    const dRail = distToRect(pRail.x, pRail.y, a, b);
    cFt = railClearance(dN, h, dRail, rowP.floorY + RAIL_HEIGHT_FT);
    railBlocked = cFt < 0;
  }
  const cValueIn = cFt * 12;
  const cValueScore = interp(C_VALUE_CURVE, cValueIn);

  // Obstructions.
  let obstruction = 0;
  let kind: ObstructionKind = 'none';
  const consider = (o: number, k: ObstructionKind) => {
    if (o > obstruction) {
      obstruction = o;
      kind = k;
    }
  };

  const above = columnsAbove(layout, cell.tier);
  if (above && above.tier.coverage[cell.piece] && above.frontOffset < cell.eyeOffset) {
    const alphaMax = Math.atan2(above.soffitY - h, cell.eyeOffset - above.frontOffset);
    const alphaNeed = Math.atan2(sport.ballFlightFt - h, planToCentre);
    const alphaFar = Math.atan2(-h, planToCentre * 2 - dN);
    consider(overhangObstruction(alphaMax, alphaNeed, alphaFar), 'overhang');
  }

  if (above && above.columns.length > 0) {
    let blocked = 0;
    const targets = 5;
    for (let i = 0; i < targets; i++) {
      const tx = -a + (2 * a * i) / (targets - 1);
      const ty = 0;
      const rayLen = Math.hypot(tx - cell.x, ty - cell.y);
      for (const col of above.columns) {
        if (col.offset >= cell.eyeOffset - 0.5) continue; // column must stand between us and the field
        const dx = col.x - cell.x;
        const dy = col.y - cell.y;
        const dc = Math.hypot(dx, dy);
        if (dc > 160 || dc > rayLen) continue;
        if (dx * (tx - cell.x) + dy * (ty - cell.y) <= 0) continue;
        const { d } = distPointSegment(col.x, col.y, cell.x, cell.y, tx, ty);
        if (d < COLUMN_RADIUS_FT + 0.6) {
          blocked++;
          break;
        }
      }
    }
    if (blocked > 0) consider(Math.min(1, 0.3 * blocked + 0.1), 'columns');
  }

  const crowd = sport.sidelineCrowd;
  if (crowd && cell.tier === 0 && PIECE_KIND[cell.piece] === 'side' && dN > crowd.fromFt) {
    // Sightline to the near hash marks (~70 ft in) must clear people standing on the sideline.
    const hashIn = 70;
    const lineH = (h * (crowd.fromFt + hashIn)) / (dN + hashIn);
    if (lineH < crowd.heightFt) consider(clamp((crowd.heightFt - lineH) / crowd.heightFt, 0, 1) * 0.8, 'bench');
  }

  if (railBlocked) consider(clamp(-cValueIn / 12, 0.15, 0.6), 'rail');

  obstruction *= fx.obstructionMult ?? 1;
  const score = seatScore(sport, distanceScore, verticalScore, horizontalScore, cValueScore, obstruction);
  return {
    score, distanceFt, distanceScore, verticalDeg, verticalScore, horizontalDeg, horizontalScore,
    cValueIn, cValueScore, obstruction, obstructionKind: kind,
  };
}
