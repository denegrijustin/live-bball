import { mulberry32, pick } from './rng';
import type { CityCharacter, Climate, Site, SiteType } from './types';

/** Procedural, entirely fictional cities and teams. */
const PREFIX = ['Port', 'New', 'East', 'West', 'North', 'Fort', 'Lake', 'Mount', 'Glen', 'Bay', 'Cedar', 'Iron', 'Silver', 'Red', 'Stone', 'High'];
const ROOT = ['Calder', 'Marrow', 'Ashby', 'Brennan', 'Corvel', 'Dunmore', 'Ellery', 'Farrow', 'Halden', 'Kestrel', 'Larkin', 'Morrow', 'Pellham', 'Quinlan', 'Rowan', 'Selby', 'Tamsin', 'Varga', 'Wexley', 'Yarrow'];
const SUFFIX = ['', '', ' City', 'ton', ' Falls', ' Harbor', 'ville', ' Springs', 'field', ' Heights'];
const MASCOT = ['Foxes', 'Ironclads', 'Comets', 'Thunderhawks', 'Stags', 'Anchors', 'Wolves', 'Gales', 'Lumberjacks', 'Mariners', 'Kodiaks', 'Rockets', 'Ospreys', 'Sentinels', 'Bison', 'Quarry Kings', 'Night Owls', 'Blizzard'];

export interface SiteTypeInfo {
  label: string;
  blurb: string;
  lotLength: [number, number];
  lotWidth: [number, number];
  maxHeight: [number, number];
  characters: CityCharacter[];
  sitePrepCost: number;
}

export const SITE_TYPES: Record<SiteType, SiteTypeInfo> = {
  urban: { label: 'Urban lot', blurb: 'Tight downtown block. Transit-friendly, no room to sprawl.', lotLength: [880, 1000], lotWidth: [720, 820], maxHeight: [190, 240], characters: ['historic', 'industrial', 'modern'], sitePrepCost: 140e6 },
  campus: { label: 'Campus', blurb: 'Leafy quad edge with tradition and walk-up crowds.', lotLength: [1050, 1250], lotWidth: [850, 1000], maxHeight: [200, 260], characters: ['historic', 'rustic', 'modern'], sitePrepCost: 60e6 },
  suburban: { label: 'Suburban land', blurb: 'Wide open acres with space for parking and tailgates.', lotLength: [1500, 2000], lotWidth: [1200, 1600], maxHeight: [260, 320], characters: ['modern', 'rustic', 'industrial'], sitePrepCost: 40e6 },
  waterfront: { label: 'Waterfront', blurb: 'Harbour views and breezes; water on one side limits depth.', lotLength: [1100, 1300], lotWidth: [780, 880], maxHeight: [210, 260], characters: ['coastal', 'industrial', 'modern'], sitePrepCost: 120e6 },
};

export interface ClimateInfo {
  label: string;
  /** Share of seats that should be covered/shaded for comfort (0-1). */
  coverNeed: number;
  /** Sun intensity 0-1 (drives shade value and orientation importance). */
  sun: number;
  /** Rain/snow exposure 0-1. */
  precip: number;
}

export const CLIMATES: Record<Climate, ClimateInfo> = {
  temperate: { label: 'Temperate', coverNeed: 0.3, sun: 0.5, precip: 0.4 },
  'hot-dry': { label: 'Hot & dry', coverNeed: 0.7, sun: 1, precip: 0.05 },
  'hot-humid': { label: 'Hot & humid', coverNeed: 0.75, sun: 0.9, precip: 0.6 },
  cold: { label: 'Cold winters', coverNeed: 0.45, sun: 0.3, precip: 0.6 },
  rainy: { label: 'Rainy', coverNeed: 0.7, sun: 0.3, precip: 1 },
  'coastal-mild': { label: 'Mild coastal', coverNeed: 0.25, sun: 0.6, precip: 0.3 },
};

export const CHARACTERS: Record<CityCharacter, string> = {
  historic: 'Historic brick-and-stone downtown',
  modern: 'Modern skyline of glass towers',
  industrial: 'Old mills, rail yards and steel bridges',
  rustic: 'Mountain-town timber and river stone',
  coastal: 'Breezy port with boardwalks and sails',
};

const CLIMATE_KEYS = Object.keys(CLIMATES) as Climate[];

function range(rand: () => number, [lo, hi]: [number, number], step = 10): number {
  return Math.round((lo + rand() * (hi - lo)) / step) * step;
}

export function generateCityName(rand: () => number): { name: string; root: string } {
  const usePrefix = rand() < 0.45;
  const root = pick(rand, ROOT);
  return { root, name: usePrefix ? `${pick(rand, PREFIX)} ${root}` : `${root}${pick(rand, SUFFIX)}` };
}

/** Generate a site from a seed. Pass overrides to pin type or climate (e.g. from the new-game dialog). */
export function generateSite(seed: number, overrides: Partial<Pick<Site, 'type' | 'climate'>> = {}): Site {
  const rand = mulberry32(seed);
  const type: SiteType = overrides.type ?? pick(rand, Object.keys(SITE_TYPES) as SiteType[]);
  const info = SITE_TYPES[type];
  const climate: Climate = overrides.climate ?? pick(rand, CLIMATE_KEYS);
  const city = generateCityName(rand);
  return {
    seed,
    cityName: city.name,
    teamName: `${city.root} ${pick(rand, MASCOT)}`,
    type,
    climate,
    character: pick(rand, info.characters),
    lotLengthFt: range(rand, info.lotLength),
    lotWidthFt: range(rand, info.lotWidth),
    maxHeightFt: range(rand, info.maxHeight, 5),
    orientationDeg: 0,
  };
}
