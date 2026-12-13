import { FACADE_DEPTH_FT, REAR_PARAPET_FT, frontLine, tierProfile } from './bowl';
import { clamp } from './curves';
import { distToRect, pointAt } from './geometry';
import { USES, generateDistrict } from './district';
import { sportConfig } from './sports';
import { TECH_BY_ID, techEffects } from './tech';
import { ERAS, PIECES, type Bowl, type StadiumDesign } from './types';

/**
 * The snap rules. Every edit passes through normalizeDesign, so an unbuildable stadium cannot exist:
 * values are clamped and rounded to their steps, upper tiers only stand where the tier below stands, overhangs are
 * limited by the tier they hang over, and the building must fit the lot and the zoning height.
 */
export const LIMITS = {
  tiers: { min: 1, max: 4 },
  rows: { min: 5, max: 60, step: 1, firstMin: 10 },
  rowDepthIn: { min: 30, max: 40, step: 1 },
  seatWidthIn: { min: 18, max: 24, step: 0.5 },
  rakeDeg: { min: 12, max: 35, step: 0.5 },
  targetCValueIn: { min: 2.4, max: 6, step: 0.1 },
  setbackFt: { min: 0, max: 40, step: 1 },
  overhangFt: { min: 0, max: 60, step: 1 },
  levelGapFt: { min: 12, max: 60, step: 1 },
  vomitorySpacingFt: { min: 50, max: 240, step: 5 },
  concourseWidthFt: { min: 20, max: 80, step: 1 },
  sidelineClearanceFt: { max: 120, step: 1 },
  endClearanceFt: { max: 120, step: 1 },
  cornerRadiusFt: { min: 10, step: 1 },
  frontRowHeightFt: { min: 3, max: 20, step: 0.5 },
  accessibleSeatPct: { min: 0.5, max: 3, step: 0.1 },
  orientationDeg: { step: 15 },
} as const;

/** Most an upper tier may overhang the one below, as a share of the lower tier's depth. */
export const MAX_OVERHANG_SHARE = 0.6;

const snap = (v: number, lo: number, hi: number, step: number) => {
  const c = clamp(Number.isFinite(v) ? v : lo, lo, hi);
  return Math.round(c / step) * step;
};
const round2 = (v: number) => Math.round(v * 100) / 100;

export interface Envelope {
  /** Half extents of the footprint along the field axes, and the plan corner radius of the outer wall. */
  halfLength: number;
  halfWidth: number;
  radius: number;
  heightFt: number;
}

/** Fast outer envelope of a bowl (no seat cells), used by the snap rules. */
export function bowlEnvelope(bowl: Bowl, sportId: StadiumDesign['sport'], maxRakeDeg?: number): Envelope {
  const sport = sportConfig(sportId);
  const f = frontLine(bowl, sport);
  let back = 0;
  let backFloor = bowl.frontRowHeightFt;
  let outer = 0;
  let top = 0;
  bowl.tiers.forEach((t, k) => {
    const T = t.rowDepthIn / 12;
    const front = k === 0 ? 0 : Math.max(back + t.setbackFt - t.overhangFt, 0);
    const floor = k === 0 ? bowl.frontRowHeightFt : backFloor + t.levelGapFt;
    const rows = tierProfile(t, front, floor, bowl.sidelineClearanceFt, maxRakeDeg);
    back = front + t.rows * T;
    backFloor = rows[rows.length - 1].floorY;
    outer = Math.max(outer, back + t.concourseWidthFt);
    top = Math.max(top, backFloor + REAR_PARAPET_FT);
  });
  outer += FACADE_DEPTH_FT;
  return { halfLength: f.A0 + outer, halfWidth: f.B0 + outer, radius: f.R0 + outer, heightFt: top };
}

/**
 * Extents of the (rotated) footprint along the lot's north-south and east-west axes. The support function of a
 * rounded rectangle in direction u is (A - R)|ux| + (B - R)|uy| + R.
 */
export function footprintOnLot(env: Envelope, orientationDeg: number): { ns: number; ew: number } {
  const th = (orientationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(th));
  const s = Math.abs(Math.sin(th));
  const a = env.halfLength - env.radius;
  const b = env.halfWidth - env.radius;
  return { ns: 2 * (a * c + b * s + env.radius), ew: 2 * (a * s + b * c + env.radius) };
}

export function fitsSite(d: StadiumDesign): { fits: boolean; lot: boolean; height: boolean } {
  const env = bowlEnvelope(d.bowl, d.sport, maxRakeFor(d));
  const fp = footprintOnLot(env, d.site.orientationDeg);
  const lot = fp.ns <= d.site.lotLengthFt + 0.5 && fp.ew <= d.site.lotWidthFt + 0.5;
  const height = aboveGradeHeight(env.heightFt, d) <= d.site.maxHeightFt + 0.5;
  return { fits: lot && height, lot, height };
}

/** Closest approach (ft) of the front-row corner arc to the field. */
export function cornerGap(bowl: Bowl, sport: ReturnType<typeof sportConfig>): number {
  const f = frontLine(bowl, sport);
  let m = Infinity;
  for (let i = 0; i <= 24; i++) {
    const p = pointAt(f, 'NE', i / 24, 0);
    m = Math.min(m, distToRect(p.x, p.y, sport.playHalfLength, sport.playHalfWidth));
  }
  return m;
}

export const MAX_RAKE_DEFAULT = 35;
export function maxRakeFor(d: StadiumDesign): number {
  return techEffects(d.tech).maxRakeDeg ?? MAX_RAKE_DEFAULT;
}
/** Height that counts against zoning: a sunken bowl hides its depth below the street. */
export function aboveGradeHeight(heightFt: number, d: StadiumDesign): number {
  return heightFt - (d.typology === 'sunken' ? d.sunkenDepthFt : 0);
}
export const SUNKEN_DEPTH = { min: 10, max: 60, step: 2 } as const;

export function normalizeDesign(input: StadiumDesign): StadiumDesign {
  const d: StadiumDesign = structuredClone(input);
  const sport = sportConfig(d.sport);
  const L = LIMITS;
  const b = d.bowl;

  // District: always present, uses must be known.
  if (!d.district || !Array.isArray(d.district.parcels)) d.district = generateDistrict(d.site.seed, d.site.type, d.site.lotWidthFt, d.site.lotLengthFt);
  for (const p of d.district.parcels) if (!USES[p.use]) p.use = 'park';
  if (!d.district.rail) d.district.rail = 'none';
  if (d.existing === undefined) d.existing = null;

  // Era, typology and technology.
  if (!ERAS.includes(d.era)) d.era = 2026;
  if (d.typology !== 'sunken') d.typology = 'bowl';
  d.sunkenDepthFt = d.typology === 'sunken' ? snap(d.sunkenDepthFt ?? 30, SUNKEN_DEPTH.min, SUNKEN_DEPTH.max, SUNKEN_DEPTH.step) : 0;
  d.tech = [...new Set(d.tech ?? [])].filter((id) => TECH_BY_ID[id] && TECH_BY_ID[id].era <= d.era).sort();
  const fx = techEffects(d.tech);
  const maxRake = fx.maxRakeDeg ?? MAX_RAKE_DEFAULT;
  const maxOverhangCap = fx.maxOverhangFt ?? L.overhangFt.max;
  const reduce = fx.clearanceReductionFt ?? 0;

  d.site.orientationDeg = ((Math.round(d.site.orientationDeg / L.orientationDeg.step) * L.orientationDeg.step) % 180 + 180) % 180;

  b.sidelineClearanceFt = snap(b.sidelineClearanceFt, Math.max(10, sport.minSidelineClearance - reduce), L.sidelineClearanceFt.max, 1);
  b.endClearanceFt = snap(b.endClearanceFt, Math.max(10, sport.minEndClearance - reduce), L.endClearanceFt.max, 1);
  const f = frontLine(b, sport);
  b.cornerRadiusFt = snap(b.cornerRadiusFt, L.cornerRadiusFt.min, Math.floor(Math.min(f.A0, f.B0)), 1);
  // Rounded corners pull the front row toward the field's corners; keep at least 60% of the clearance there.
  const minCorner = 0.6 * Math.min(b.sidelineClearanceFt, b.endClearanceFt);
  while (b.cornerRadiusFt > L.cornerRadiusFt.min && cornerGap(b, sport) < minCorner) b.cornerRadiusFt -= 2;
  b.cornerRadiusFt = Math.max(L.cornerRadiusFt.min, b.cornerRadiusFt);
  b.frontRowHeightFt = snap(b.frontRowHeightFt, L.frontRowHeightFt.min, L.frontRowHeightFt.max, L.frontRowHeightFt.step);
  b.accessibleSeatPct = round2(snap(b.accessibleSeatPct, L.accessibleSeatPct.min, L.accessibleSeatPct.max, L.accessibleSeatPct.step));

  if (b.tiers.length === 0) throw new Error('A bowl needs at least one tier');
  b.tiers = b.tiers.slice(0, L.tiers.max);
  b.tiers.forEach((t, k) => {
    t.rows = snap(t.rows, k === 0 ? L.rows.firstMin : L.rows.min, L.rows.max, 1);
    t.rowDepthIn = snap(t.rowDepthIn, L.rowDepthIn.min, L.rowDepthIn.max, 1);
    t.seatWidthIn = snap(t.seatWidthIn, L.seatWidthIn.min, L.seatWidthIn.max, L.seatWidthIn.step);
    t.rakeDeg = round2(snap(t.rakeDeg, L.rakeDeg.min, maxRake, L.rakeDeg.step));
    t.targetCValueIn = round2(snap(t.targetCValueIn, L.targetCValueIn.min, L.targetCValueIn.max, L.targetCValueIn.step));
    t.vomitorySpacingFt = snap(t.vomitorySpacingFt, L.vomitorySpacingFt.min, L.vomitorySpacingFt.max, L.vomitorySpacingFt.step);
    t.concourseWidthFt = snap(t.concourseWidthFt, L.concourseWidthFt.min, L.concourseWidthFt.max, 1);
    if (t.rakeMode !== 'optimized') t.rakeMode = 'constant';
    if (t.support !== 'columns') t.support = 'cantilever';
    for (const p of PIECES) t.coverage[p] = Boolean(t.coverage[p]);
    if (k === 0) {
      t.setbackFt = 0;
      t.overhangFt = 0;
      t.levelGapFt = 0;
      if (!PIECES.some((p) => t.coverage[p])) for (const p of PIECES) t.coverage[p] = true;
    } else {
      const prev = b.tiers[k - 1];
      // An upper tier only stands where the tier below stands.
      for (const p of PIECES) t.coverage[p] = t.coverage[p] && prev.coverage[p];
      if (!PIECES.some((p) => t.coverage[p])) for (const p of PIECES) t.coverage[p] = prev.coverage[p];
      t.setbackFt = snap(t.setbackFt, L.setbackFt.min, L.setbackFt.max, 1);
      const prevDepth = (prev.rows * prev.rowDepthIn) / 12;
      const maxOverhang = Math.min(maxOverhangCap, Math.floor(prevDepth * (fx.maxOverhangFt ? 0.8 : MAX_OVERHANG_SHARE)) + t.setbackFt);
      t.overhangFt = snap(t.overhangFt, 0, maxOverhang, 1);
      t.levelGapFt = snap(t.levelGapFt, L.levelGapFt.min, L.levelGapFt.max, 1);
    }
  });

  // Fit the lot and the height limit: trim rows from the top tier down, then concourses, then clearances.
  for (let guard = 0; guard < 400; guard++) {
    const fit = fitsSite(d);
    if (fit.fits) break;
    let changed = false;
    for (let k = b.tiers.length - 1; k >= 0 && !changed; k--) {
      const t = b.tiers[k];
      const min = k === 0 ? L.rows.firstMin : L.rows.min;
      if (t.rows > min) {
        t.rows -= 1;
        changed = true;
      }
    }
    if (!changed && fit.lot) {
      for (const t of b.tiers) if (t.levelGapFt > L.levelGapFt.min) { t.levelGapFt -= 1; changed = true; }
    }
    if (!changed) {
      for (const t of b.tiers) if (t.concourseWidthFt > L.concourseWidthFt.min) { t.concourseWidthFt -= 2; changed = true; }
    }
    if (!changed) {
      if (b.endClearanceFt > sport.minEndClearance - reduce + 1) { b.endClearanceFt -= 2; changed = true; }
      if (b.sidelineClearanceFt > sport.minSidelineClearance - reduce + 1) { b.sidelineClearanceFt -= 2; changed = true; }
    }
    if (!changed && b.tiers.length > 1) { b.tiers.pop(); changed = true; }
    if (!changed) break;
  }

  if (d.budget !== null) d.budget = Math.max(1e8, Math.round(d.budget / 1e6) * 1e6);
  return d;
}
