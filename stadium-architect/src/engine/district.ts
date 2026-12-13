import { clamp100, interp, type Curve } from './curves';
import { mulberry32, pick } from './rng';
import type { SiteType } from './types';

/**
 * The stadium district: a fixed plot of land around the stadium lot that the player can explore on foot and plan.
 * Plan coordinates are world-aligned (x east, y north, ft) and centred on the stadium lot.
 *
 * Layout: the stadium lot, a ring road around it, then a grid of blocks out to the district edge, separated by
 * streets. Each block is a parcel with a use. One side of a waterfront district is water.
 */
export type ParcelUse = 'plaza' | 'tailgate' | 'parking' | 'transit' | 'mixed-use' | 'fan-zone' | 'park' | 'practice';
export type WaterSide = 'none' | 'east' | 'west' | 'north' | 'south';

export interface Parcel {
  id: string;
  /** Centre and size (ft), world plan coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
  use: ParcelUse;
  /** Name of a heritage parcel the community cares about (existing venues). */
  heritage?: string;
  /** Seeded variety for rendering (building heights, tree placement). */
  seed: number;
}

export interface Street {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface District {
  widthFt: number;
  lengthFt: number;
  water: WaterSide;
  /** Side of the district with a rail line (boosts transit). */
  rail: WaterSide;
  parcels: Parcel[];
}

export interface UseInfo {
  label: string;
  color: string;
  blurb: string;
  /** Development cost per square foot ($) and flat cost ($). */
  costSqFt: number;
  flatCost: number;
  /** Non-game-day revenue per acre per year ($). */
  revenuePerAcre: number;
}

export const USES: Record<ParcelUse, UseInfo> = {
  plaza: { label: 'Plaza', color: '#c9b79c', blurb: 'Open paving and trees. Crowds spread out; the city gets a front porch.', costSqFt: 45, flatCost: 0, revenuePerAcre: 50e3 },
  tailgate: { label: 'Tailgate lot', color: '#7fae5a', blurb: 'Grass lots for grills and tents. Tradition lives here.', costSqFt: 8, flatCost: 0, revenuePerAcre: 20e3 },
  parking: { label: 'Parking', color: '#5d6470', blurb: 'Surface parking: easy arrival, dead the other 355 days.', costSqFt: 14, flatCost: 0, revenuePerAcre: 60e3 },
  transit: { label: 'Transit hub', color: '#3b82c4', blurb: 'Rail and bus station: moves 15,000 fans an hour.', costSqFt: 120, flatCost: 140e6, revenuePerAcre: 0 },
  'mixed-use': { label: 'Mixed-use block', color: '#b26b4a', blurb: 'Apartments, bars and offices. Year-round life and rent.', costSqFt: 260, flatCost: 0, revenuePerAcre: 1.4e6 },
  'fan-zone': { label: 'Fan zone', color: '#d9480f', blurb: 'Stage, screens and food trucks for the pregame party.', costSqFt: 30, flatCost: 6e6, revenuePerAcre: 250e3 },
  park: { label: 'Park', color: '#3f8f4f', blurb: 'Lawns and paths. Calm on non-game days.', costSqFt: 22, flatCost: 0, revenuePerAcre: 0 },
  practice: { label: 'Practice field', color: '#5aa469', blurb: 'Team training ground and open practices.', costSqFt: 20, flatCost: 12e6, revenuePerAcre: 30e3 },
};

export const PARCEL_USES = Object.keys(USES) as ParcelUse[];
export const ACRE = 43560;
export const RING_ROAD_FT = 80;
export const STREET_FT = 60;
export const BLOCK_FT = 340;

const DISTRICT_SIZE: Record<SiteType, { ringsX: number; ringsY: number }> = {
  urban: { ringsX: 1, ringsY: 1 },
  campus: { ringsX: 2, ringsY: 1 },
  suburban: { ringsX: 2, ringsY: 2 },
  waterfront: { ringsX: 1, ringsY: 1 },
};

const DEFAULT_MIX: Record<SiteType, ParcelUse[]> = {
  urban: ['mixed-use', 'mixed-use', 'mixed-use', 'plaza', 'parking', 'transit', 'mixed-use', 'fan-zone'],
  campus: ['park', 'tailgate', 'tailgate', 'practice', 'plaza', 'parking', 'tailgate', 'park'],
  suburban: ['parking', 'parking', 'parking', 'tailgate', 'tailgate', 'parking', 'parking', 'fan-zone'],
  waterfront: ['plaza', 'mixed-use', 'parking', 'park', 'mixed-use', 'transit', 'fan-zone', 'parking'],
};

/** Lay out the district around a lot. Uses are seeded from the site type. */
export function generateDistrict(seed: number, siteType: SiteType, lotWidthFt: number, lotLengthFt: number): District {
  const rand = mulberry32(seed ^ 0x5eed);
  const { ringsX, ringsY } = DISTRICT_SIZE[siteType];
  const water: WaterSide = siteType === 'waterfront' ? pick(rand, ['east', 'west', 'south'] as const) : 'none';
  const innerW = lotWidthFt + 2 * RING_ROAD_FT;
  const innerL = lotLengthFt + 2 * RING_ROAD_FT;
  const widthFt = innerW + 2 * ringsX * (BLOCK_FT + STREET_FT);
  const lengthFt = innerL + 2 * ringsY * (BLOCK_FT + STREET_FT);

  // Block boundaries along each axis: outer rings of fixed size, the middle band spans the lot + ring road and is
  // split into blocks of about BLOCK_FT.
  const axis = (inner: number, rings: number): [number, number][] => {
    const bands: [number, number][] = [];
    const half = inner / 2;
    for (let r = rings; r >= 1; r--) {
      const outer = half + r * (BLOCK_FT + STREET_FT);
      bands.push([-outer, -outer + BLOCK_FT]);
    }
    const n = Math.max(1, Math.round(inner / (BLOCK_FT + STREET_FT)));
    const span = (inner + STREET_FT) / n;
    for (let i = 0; i < n; i++) bands.push([-half + i * span, -half + (i + 1) * span - STREET_FT]);
    for (let r = 1; r <= rings; r++) {
      const outer = half + r * (BLOCK_FT + STREET_FT);
      bands.push([outer - BLOCK_FT, outer]);
    }
    return bands;
  };
  const xs = axis(innerW, ringsX);
  const ys = axis(innerL, ringsY);
  const halfW = innerW / 2;
  const halfL = innerL / 2;

  const parcels: Parcel[] = [];
  const mix = DEFAULT_MIX[siteType];
  let i = 0;
  for (const [x0, x1] of xs) {
    for (const [y0, y1] of ys) {
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      // Skip the lot + ring road in the middle.
      if (Math.abs(cx) < halfW && Math.abs(cy) < halfL) continue;
      if (isUnderWater(water, cx, cy, halfW, halfL)) continue;
      const use = mix[(i + Math.floor(rand() * 3)) % mix.length];
      parcels.push({ id: `p${i}`, x: cx, y: cy, w: x1 - x0, h: y1 - y0, use, seed: Math.floor(rand() * 1e9) });
      i++;
    }
  }
  // Guarantee one transit hub in urban/waterfront districts, close to the lot.
  if ((siteType === 'urban' || siteType === 'waterfront') && !parcels.some((p) => p.use === 'transit') && parcels.length) {
    const nearest = [...parcels].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    nearest.use = 'transit';
  }
  return { widthFt, lengthFt, water, rail: 'none', parcels };
}

function isUnderWater(water: WaterSide, x: number, y: number, halfW: number, halfL: number): boolean {
  switch (water) {
    case 'east': return x > halfW;
    case 'west': return x < -halfW;
    case 'south': return y < -halfL;
    case 'north': return y > halfL;
    default: return false;
  }
}

/** Streets for rendering and walking: the ring road plus the grid between blocks. */
export function districtStreets(d: District, lotWidthFt: number, lotLengthFt: number): Street[] {
  const s: Street[] = [];
  const innerW = lotWidthFt + 2 * RING_ROAD_FT;
  const innerL = lotLengthFt + 2 * RING_ROAD_FT;
  // Ring road.
  s.push({ x: 0, y: innerL / 2 - RING_ROAD_FT / 2, w: innerW, h: RING_ROAD_FT });
  s.push({ x: 0, y: -innerL / 2 + RING_ROAD_FT / 2, w: innerW, h: RING_ROAD_FT });
  s.push({ x: innerW / 2 - RING_ROAD_FT / 2, y: 0, w: RING_ROAD_FT, h: innerL });
  s.push({ x: -innerW / 2 + RING_ROAD_FT / 2, y: 0, w: RING_ROAD_FT, h: innerL });
  // Grid: gaps between parcels along both axes become streets spanning the district.
  const xsEdges = new Set<number>();
  const ysEdges = new Set<number>();
  for (const p of d.parcels) {
    xsEdges.add(Math.round(p.x + p.w / 2));
    ysEdges.add(Math.round(p.y + p.h / 2));
  }
  for (const e of xsEdges) if (e + STREET_FT / 2 < d.widthFt / 2) s.push({ x: e + STREET_FT / 2, y: 0, w: STREET_FT, h: d.lengthFt });
  for (const e of ysEdges) if (e + STREET_FT / 2 < d.lengthFt / 2) s.push({ x: 0, y: e + STREET_FT / 2, w: d.widthFt, h: STREET_FT });
  return s;
}

// ---- Scoring ----

export interface DistrictStats {
  acres: Record<ParcelUse, number>;
  counts: Record<ParcelUse, number>;
  /** Share of fans the district can get to the game (1 = everyone). */
  arrivalShare: number;
  arrivalScore: number;
  /** Variety and life of the district, 0-100. */
  lifeScore: number;
  socialBonus: number;
  tailgateAcres: number;
  annualRevenue: number;
  cost: number;
}

export const ARRIVAL_CURVE: Curve = [[0.3, 20], [0.6, 55], [0.9, 85], [1.1, 100]];
const WALK_UP: Record<SiteType, number> = { urban: 0.3, campus: 0.35, waterfront: 0.2, suburban: 0.05 };
const FANS_PER_CAR = 2.6;
const SQFT_PER_CAR = 330;
const TRANSIT_SHARE = 0.25;

export function districtStats(d: District, siteType: SiteType, capacity: number): DistrictStats {
  const acres = Object.fromEntries(PARCEL_USES.map((u) => [u, 0])) as Record<ParcelUse, number>;
  const counts = Object.fromEntries(PARCEL_USES.map((u) => [u, 0])) as Record<ParcelUse, number>;
  let cost = 0;
  let annualRevenue = 0;
  for (const p of d.parcels) {
    const area = p.w * p.h;
    acres[p.use] += area / ACRE;
    counts[p.use] += 1;
    cost += area * USES[p.use].costSqFt + USES[p.use].flatCost;
    annualRevenue += (area / ACRE) * USES[p.use].revenuePerAcre;
  }
  const cap = Math.max(capacity, 1);
  const byCar = Math.min(1, (acres.parking * ACRE / SQFT_PER_CAR) * FANS_PER_CAR / cap);
  const byTransit = Math.min(0.8, counts.transit * TRANSIT_SHARE * (d.rail && d.rail !== 'none' ? 1.5 : 1));
  // Tailgate lots double as overflow parking.
  const overflow = Math.min(0.2, (acres.tailgate * ACRE / (SQFT_PER_CAR * 2)) * FANS_PER_CAR / cap);
  const arrivalShare = byCar + byTransit + overflow + WALK_UP[siteType];
  const plazaBonus = Math.min(10, acres.plaza * 1.2);
  const arrivalScore = clamp100(interp(ARRIVAL_CURVE, arrivalShare) + plazaBonus);

  const total = Math.max(d.parcels.reduce((s, p) => s + p.w * p.h, 0) / ACRE, 1);
  const distinct = PARCEL_USES.filter((u) => counts[u] > 0 && u !== 'parking').length;
  const parkingShare = acres.parking / total;
  const lifeScore = clamp100(30 + distinct * 9 + (acres['mixed-use'] / total) * 40 + (acres.park + acres.plaza) / total * 30 - Math.max(0, parkingShare - 0.3) * 80);
  const socialBonus = Math.min(25, counts['fan-zone'] * 8 + acres.plaza * 0.8);
  return { acres, counts, arrivalShare, arrivalScore, lifeScore, socialBonus, tailgateAcres: acres.tailgate, annualRevenue, cost };
}
