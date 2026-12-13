import { generateDistrict } from './district';
import { generateSite } from './site';
import { sportConfig } from './sports';
import { normalizeDesign } from './normalize';
import {
  PIECES, type Bowl, type Era, type Climate, type Coverage, type GameMode, type MarketLevel, type Piece, type SeatingTier,
  type SiteType, type SportId, type StadiumDesign,
} from './types';

export type TemplateId = 'classic' | 'modern' | 'intimate' | 'mega' | 'horseshoe';

export interface TemplateInfo {
  id: TemplateId;
  name: string;
  blurb: string;
}

export const TEMPLATES: TemplateInfo[] = [
  { id: 'classic', name: 'Classic', blurb: 'Two-tier oval on columns. Brick, cheap, a little old-school.' },
  { id: 'modern', name: 'Modern', blurb: 'Three tiers, suites in between, cantilevered and glassy.' },
  { id: 'intimate', name: 'Intimate', blurb: 'Boxy, steep and close. Loud, but tight on comfort.' },
  { id: 'mega', name: 'Mega', blurb: 'Huge three-tier bowl for the biggest crowds.' },
  { id: 'horseshoe', name: 'Horseshoe', blurb: 'One end left open to the skyline.' },
];

export const allCoverage = (): Coverage => Object.fromEntries(PIECES.map((p) => [p, true])) as Coverage;
export const coverageExcept = (...off: Piece[]): Coverage =>
  Object.fromEntries(PIECES.map((p) => [p, !off.includes(p)])) as Coverage;

let tierCounter = 0;
export function newTierId(): string {
  tierCounter += 1;
  return `t${Date.now().toString(36)}${tierCounter}`;
}

export function makeTier(index: number, over: Partial<SeatingTier> = {}): SeatingTier {
  return {
    id: newTierId(),
    name: ['Lower Bowl', 'Mezzanine', 'Upper Deck', 'Skydeck'][index] ?? `Tier ${index + 1}`,
    rows: index === 0 ? 34 : 26,
    rowDepthIn: 33,
    seatWidthIn: 20,
    rakeMode: 'constant',
    rakeDeg: index === 0 ? 22 : 30,
    targetCValueIn: 3.5,
    setbackFt: 0,
    overhangFt: index === 0 ? 0 : 20,
    levelGapFt: 16,
    support: 'cantilever',
    coverage: allCoverage(),
    vomitorySpacingFt: 80,
    concourseWidthFt: 40,
    ...over,
  };
}

export function templateBowl(id: TemplateId): Bowl {
  switch (id) {
    case 'classic':
      return {
        sidelineClearanceFt: 40, endClearanceFt: 30, cornerRadiusFt: 110, frontRowHeightFt: 5, accessibleSeatPct: 0.8,
        tiers: [
          makeTier(0, { rows: 40, rakeDeg: 21, seatWidthIn: 19, rowDepthIn: 32, vomitorySpacingFt: 95, concourseWidthFt: 36 }),
          makeTier(1, { rows: 30, rakeDeg: 32, seatWidthIn: 19, rowDepthIn: 32, overhangFt: 28, support: 'columns', levelGapFt: 14, concourseWidthFt: 34, vomitorySpacingFt: 100 }),
        ],
      };
    case 'modern':
      return {
        sidelineClearanceFt: 38, endClearanceFt: 30, cornerRadiusFt: 55, frontRowHeightFt: 7, accessibleSeatPct: 1.2,
        tiers: [
          makeTier(0, { rows: 32, rakeMode: 'optimized', targetCValueIn: 3.5, seatWidthIn: 21, rowDepthIn: 34, concourseWidthFt: 45 }),
          makeTier(1, { name: 'Club Level', rows: 14, rakeDeg: 27, rakeMode: 'optimized', targetCValueIn: 3, seatWidthIn: 22, rowDepthIn: 36, overhangFt: 6, levelGapFt: 22, concourseWidthFt: 50 }),
          makeTier(2, { rows: 30, rakeMode: 'optimized', targetCValueIn: 2.6, seatWidthIn: 20, rowDepthIn: 33, overhangFt: 4, setbackFt: 6, levelGapFt: 18, concourseWidthFt: 40 }),
        ],
      };
    case 'intimate':
      return {
        sidelineClearanceFt: 32, endClearanceFt: 26, cornerRadiusFt: 30, frontRowHeightFt: 8, accessibleSeatPct: 1,
        tiers: [
          makeTier(0, { rows: 36, rakeDeg: 26, rakeMode: 'optimized', targetCValueIn: 3.8, seatWidthIn: 19.5, rowDepthIn: 32, vomitorySpacingFt: 75 }),
          makeTier(1, { rows: 36, rakeDeg: 33, rakeMode: 'optimized', targetCValueIn: 2.8, seatWidthIn: 19.5, rowDepthIn: 32, overhangFt: 24, levelGapFt: 14, vomitorySpacingFt: 85 }),
        ],
      };
    case 'mega':
      return {
        sidelineClearanceFt: 42, endClearanceFt: 34, cornerRadiusFt: 80, frontRowHeightFt: 6, accessibleSeatPct: 1,
        tiers: [
          makeTier(0, { rows: 35, rakeDeg: 22, seatWidthIn: 20, rowDepthIn: 33 }),
          makeTier(1, { rows: 16, rakeDeg: 28, rakeMode: 'optimized', targetCValueIn: 3, seatWidthIn: 21, rowDepthIn: 35, overhangFt: 10, levelGapFt: 20 }),
          makeTier(2, { rows: 32, rakeDeg: 34, rakeMode: 'optimized', targetCValueIn: 2.4, seatWidthIn: 20, rowDepthIn: 33, overhangFt: 8, setbackFt: 4, levelGapFt: 16 }),
        ],
      };
    case 'horseshoe':
      return {
        sidelineClearanceFt: 38, endClearanceFt: 30, cornerRadiusFt: 90, frontRowHeightFt: 6, accessibleSeatPct: 1,
        tiers: [
          makeTier(0, { rows: 44, rakeDeg: 22, seatWidthIn: 20, rowDepthIn: 33, coverage: coverageExcept('W') }),
          makeTier(1, { rows: 36, rakeDeg: 33, seatWidthIn: 20, rowDepthIn: 33, overhangFt: 22, levelGapFt: 15, coverage: coverageExcept('W', 'NW', 'SW') }),
        ],
      };
  }
}

const FACADE_BY_TEMPLATE = { classic: 'brick', modern: 'glass', intimate: 'steel', mega: 'steel', horseshoe: 'stone' } as const;

export interface NewDesignOptions {
  sport: SportId;
  level: MarketLevel;
  mode: GameMode;
  template: TemplateId;
  seed: number;
  siteType?: SiteType;
  climate?: Climate;
  era?: Era;
}

export function newDesign(o: NewDesignOptions): StadiumDesign {
  const sport = sportConfig(o.sport);
  const site = generateSite(o.seed, { type: o.siteType, climate: o.climate });
  const d: StadiumDesign = {
    version: 1,
    id: `d${o.seed.toString(36)}${Date.now().toString(36)}`,
    name: `${site.cityName} Stadium`,
    sport: o.sport,
    level: o.level,
    mode: o.mode,
    budget: o.mode === 'sandbox' ? null : sport.budget[o.level],
    site,
    era: o.era ?? 2026,
    typology: 'bowl',
    sunkenDepthFt: 0,
    tech: [],
    district: generateDistrict(o.seed, site.type, site.lotWidthFt, site.lotLengthFt),
    bowl: templateBowl(o.template),
    roof: { type: 'open', coveragePct: 0 },
    concourses: { openToBowl: false, ramps: 4, elevators: 12, gates: 8 },
    premium: { suites: 0, clubSeats: 0, fieldLevelClubs: 0 },
    amenities: { restroomFixturesPer1000: 14, concessionPosPer1000: 4, foodVariety: 5, kidsZones: 1 },
    entertainment: {
      boards: [{ type: 'endzone', areaSqFt: 7000 }, { type: 'endzone', areaSqFt: 7000 }],
      audioQuality: 6, standingSpaces: 2,
    },
    exterior: { facade: FACADE_BY_TEMPLATE[o.template], accentColor: '#d9480f', seatColor: '#1c4e80' },
    existing: null,
  };
  return normalizeDesign(d);
}

/** Swap in a template's bowl but keep the site, sport and identity. */
export function applyTemplate(d: StadiumDesign, template: TemplateId): StadiumDesign {
  return normalizeDesign({ ...d, bowl: templateBowl(template), exterior: { ...d.exterior, facade: FACADE_BY_TEMPLATE[template] } });
}
