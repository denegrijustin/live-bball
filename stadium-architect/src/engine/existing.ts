import { generateDistrict, type District, type ParcelUse, type WaterSide } from './district';
import { normalizeDesign } from './normalize';
import { generateSite } from './site';
import { sportConfig } from './sports';
import { coverageExcept, makeTier } from './templates';
import type {
  Bowl, CityCharacter, Climate, FacadeMaterial, MarketLevel, Piece, SiteType, SportId, StadiumDesign,
} from './types';

/**
 * Existing venues: start a commission from a stadium that is already standing, in a district with its own
 * character. All venues are fictional, modelled on recognisable types of real stadiums.
 *
 * Each venue has signature traits. Keeping them through a renovation scores "Heritage & soul" in the Design pillar;
 * keeping existing tiers and facade unchanged makes them much cheaper than new construction.
 */
export type Signature =
  | { kind: 'facade'; material: FacadeMaterial; label: string }
  | { kind: 'open-end'; piece: Piece; label: string }
  | { kind: 'max-height'; ft: number; label: string }
  | { kind: 'max-tiers'; count: number; label: string }
  | { kind: 'oval'; minRadiusFt: number; label: string }
  | { kind: 'sunken'; label: string }
  | { kind: 'parcel'; parcelId: string; use: ParcelUse; label: string }
  | { kind: 'orientation'; deg: number; label: string };

export interface ExistingVenue {
  id: string;
  name: string;
  builtYear: number;
  story: string;
  /** The type of real-world venue it is modelled on (descriptive, no real names). */
  archetype: string;
  signatures: Signature[];
  /** The bowl as found, used to price renovation vs rebuild. */
  baseline: { bowl: Bowl; facade: FacadeMaterial };
}

interface VenueSpec {
  id: string;
  name: string;
  builtYear: number;
  archetype: string;
  story: string;
  sport: SportId;
  level: MarketLevel;
  siteType: SiteType;
  climate: Climate;
  character: CityCharacter;
  facade: FacadeMaterial;
  water?: WaterSide;
  rail?: WaterSide;
  sunkenDepthFt?: number;
  orientationDeg: number;
  bowl: () => Bowl;
  /** Named heritage parcels: [index in the parcel list nearest the lot, use, name]. */
  heritage?: { use: ParcelUse; name: string }[];
  signatures: (district: District) => Signature[];
}

function heritageParcel(district: District, use: ParcelUse, name: string, taken: Set<string>): string | null {
  const candidates = district.parcels
    .filter((p) => !taken.has(p.id))
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const p = candidates[0];
  if (!p) return null;
  p.use = use;
  p.heritage = name;
  taken.add(p.id);
  return p.id;
}

const SPECS: VenueSpec[] = [
  {
    id: 'riverside-coliseum', name: 'Riverside Memorial Coliseum', builtYear: 1966,
    archetype: '1960s circular multi-purpose “cookie-cutter” bowl',
    story: 'A round concrete doughnut built for two sports and loved by neither. Fans sit far from the sidelines, but the river views and the old tailgate flats are sacred.',
    sport: 'nfl', level: 'mid', siteType: 'waterfront', climate: 'temperate', character: 'industrial', facade: 'stone',
    water: 'east', orientationDeg: 30,
    bowl: () => ({
      sidelineClearanceFt: 70, endClearanceFt: 30, cornerRadiusFt: 150, frontRowHeightFt: 4, accessibleSeatPct: 0.5,
      tiers: [
        makeTier(0, { rows: 30, rakeDeg: 18, seatWidthIn: 18.5, rowDepthIn: 30, vomitorySpacingFt: 140, concourseWidthFt: 24 }),
        makeTier(1, { rows: 22, rakeDeg: 26, seatWidthIn: 18.5, rowDepthIn: 30, overhangFt: 22, support: 'columns', levelGapFt: 16, concourseWidthFt: 22, vomitorySpacingFt: 150 }),
        makeTier(2, { rows: 22, rakeDeg: 30, seatWidthIn: 18.5, rowDepthIn: 30, overhangFt: 12, support: 'columns', levelGapFt: 14, concourseWidthFt: 22, vomitorySpacingFt: 150 }),
      ],
    }),
    heritage: [{ use: 'tailgate', name: 'The River Flats' }],
    signatures: () => [
      { kind: 'oval', minRadiusFt: 110, label: 'The round “doughnut” silhouette' },
      { kind: 'facade', material: 'stone', label: 'Board-formed concrete and stone' },
    ],
  },
  {
    id: 'college-horseshoe', name: 'Old Quad Horseshoe', builtYear: 1924,
    archetype: '1920s collegiate brick horseshoe',
    story: 'A brick horseshoe open to the chapel lawn. The band marches in through the open end and the elm grove tailgate is older than the stadium.',
    sport: 'nfl', level: 'small', siteType: 'campus', climate: 'cold', character: 'historic', facade: 'brick',
    orientationDeg: 0,
    bowl: () => ({
      sidelineClearanceFt: 34, endClearanceFt: 28, cornerRadiusFt: 70, frontRowHeightFt: 3, accessibleSeatPct: 0.5,
      tiers: [
        makeTier(0, { rows: 48, rakeDeg: 20, seatWidthIn: 18, rowDepthIn: 30, coverage: coverageExcept('S'), vomitorySpacingFt: 160, concourseWidthFt: 20 }),
        makeTier(1, { rows: 18, rakeDeg: 28, seatWidthIn: 18, rowDepthIn: 30, overhangFt: 16, support: 'columns', levelGapFt: 13, coverage: { N: true, S: false, E: false, W: false, NE: false, NW: false, SE: false, SW: false }, concourseWidthFt: 20 }),
      ],
    }),
    heritage: [{ use: 'park', name: 'Chapel Lawn' }, { use: 'tailgate', name: 'The Elm Grove' }],
    signatures: () => [
      { kind: 'open-end', piece: 'S', label: 'The open south end facing the chapel' },
      { kind: 'facade', material: 'brick', label: 'Collegiate brick arches' },
      { kind: 'max-height', ft: 150, label: 'Stays below the chapel spire (150 ft)' },
    ],
  },
  {
    id: 'ironworks-yard', name: 'Ironworks Yard', builtYear: 1958,
    archetype: 'Mid-century downtown venue squeezed beside a rail yard',
    story: 'Steel trusses, a freight line on the west edge and a neighbourhood that grew up around it. Tight, loud and obstructed.',
    sport: 'nfl', level: 'marquee', siteType: 'urban', climate: 'rainy', character: 'industrial', facade: 'steel',
    rail: 'west', orientationDeg: 15,
    bowl: () => ({
      sidelineClearanceFt: 32, endClearanceFt: 26, cornerRadiusFt: 25, frontRowHeightFt: 4, accessibleSeatPct: 0.6,
      tiers: [
        makeTier(0, { rows: 34, rakeDeg: 22, seatWidthIn: 18.5, rowDepthIn: 31, vomitorySpacingFt: 120, concourseWidthFt: 22 }),
        makeTier(1, { rows: 34, rakeDeg: 30, seatWidthIn: 18.5, rowDepthIn: 31, overhangFt: 30, support: 'columns', levelGapFt: 13, concourseWidthFt: 22, vomitorySpacingFt: 130 }),
      ],
    }),
    heritage: [{ use: 'transit', name: 'Union Freight Depot' }],
    signatures: () => [
      { kind: 'facade', material: 'steel', label: 'Riveted steel trusses' },
      { kind: 'max-tiers', count: 2, label: 'Two steep decks wrapping the field' },
    ],
  },
  {
    id: 'cedar-hollow', name: 'Cedar Hollow Bowl', builtYear: 1936,
    archetype: 'Depression-era bowl dug into a natural hollow',
    story: 'A works-project bowl carved into a wooded hollow. From the rim road you can barely see it; inside, it is all stone terraces and pines.',
    sport: 'nfl', level: 'small', siteType: 'campus', climate: 'temperate', character: 'rustic', facade: 'stone',
    sunkenDepthFt: 36, orientationDeg: 345,
    bowl: () => ({
      sidelineClearanceFt: 36, endClearanceFt: 30, cornerRadiusFt: 120, frontRowHeightFt: 3, accessibleSeatPct: 0.5,
      tiers: [makeTier(0, { rows: 58, rakeDeg: 21, seatWidthIn: 18, rowDepthIn: 30, vomitorySpacingFt: 170, concourseWidthFt: 26 })],
    }),
    heritage: [{ use: 'park', name: 'The Pine Rim' }],
    signatures: () => [
      { kind: 'sunken', label: 'Sunk into the hollow' },
      { kind: 'max-tiers', count: 2, label: 'Low, terraced profile' },
      { kind: 'facade', material: 'stone', label: 'Hand-laid stone terraces' },
    ],
  },
  {
    id: 'harborview', name: 'Harborview Field', builtYear: 1998,
    archetype: '1990s two-deck stadium with a harbour-facing open end',
    story: 'Built when every stadium wanted a skyline view. The open north end frames the harbour cranes, but the suites are dated and the concourses are tight.',
    sport: 'nfl', level: 'mid', siteType: 'waterfront', climate: 'coastal-mild', character: 'coastal', facade: 'glass',
    water: 'north', orientationDeg: 0,
    bowl: () => ({
      sidelineClearanceFt: 40, endClearanceFt: 32, cornerRadiusFt: 70, frontRowHeightFt: 5, accessibleSeatPct: 0.8,
      tiers: [
        makeTier(0, { rows: 38, rakeDeg: 21, seatWidthIn: 19, rowDepthIn: 32, coverage: coverageExcept('E'), concourseWidthFt: 28 }),
        makeTier(1, { name: 'Suite Level', rows: 8, rakeDeg: 24, seatWidthIn: 21, rowDepthIn: 34, overhangFt: 6, levelGapFt: 18, coverage: coverageExcept('E', 'NE', 'SE'), concourseWidthFt: 26 }),
        makeTier(2, { rows: 30, rakeDeg: 32, seatWidthIn: 19, rowDepthIn: 32, overhangFt: 14, levelGapFt: 16, coverage: coverageExcept('E', 'NE', 'SE'), concourseWidthFt: 26 }),
      ],
    }),
    signatures: () => [
      { kind: 'open-end', piece: 'E', label: 'The open end framing the harbour' },
      { kind: 'orientation', deg: 0, label: 'Aligned on the harbour axis' },
    ],
  },
];

export interface ExistingInfo { id: string; name: string; builtYear: number; archetype: string; story: string; level: MarketLevel; siteType: SiteType }
export const EXISTING_VENUES: ExistingInfo[] = SPECS.map(({ id, name, builtYear, archetype, story, level, siteType }) => ({ id, name, builtYear, archetype, story, level, siteType }));

export function existingDesign(id: string, seed: number, mode: StadiumDesign['mode']): StadiumDesign {
  const spec = SPECS.find((s) => s.id === id);
  if (!spec) throw new Error(`Unknown venue ${id}`);
  const site = generateSite(seed, { type: spec.siteType, climate: spec.climate });
  site.character = spec.character;
  site.orientationDeg = spec.orientationDeg;
  // Existing venues sit on a lot that already fits them, with room to grow.
  site.lotLengthFt = Math.max(site.lotLengthFt, 1000);
  site.lotWidthFt = Math.max(site.lotWidthFt, 820);
  site.maxHeightFt = Math.max(site.maxHeightFt, 200);
  const district = generateDistrict(seed, spec.siteType, site.lotWidthFt, site.lotLengthFt);
  if (spec.water) district.water = spec.water;
  district.rail = spec.rail ?? 'none';
  const taken = new Set<string>();
  const sigs = spec.signatures(district);
  for (const h of spec.heritage ?? []) {
    const pid = heritageParcel(district, h.use, h.name, taken);
    if (pid) sigs.push({ kind: 'parcel', parcelId: pid, use: h.use, label: `Keep ${h.name}` });
  }
  const bowl = spec.bowl();
  const sport = sportConfig(spec.sport);
  const d: StadiumDesign = {
    version: 1,
    id: `x${seed.toString(36)}${Date.now().toString(36)}`,
    name: spec.name,
    sport: spec.sport,
    level: spec.level,
    mode,
    budget: mode === 'sandbox' ? null : Math.round(sport.budget[spec.level] * 0.75),
    site,
    era: 2026,
    typology: spec.sunkenDepthFt ? 'sunken' : 'bowl',
    sunkenDepthFt: spec.sunkenDepthFt ?? 0,
    tech: [],
    district,
    bowl,
    roof: { type: 'open', coveragePct: 0 },
    concourses: { openToBowl: false, ramps: 2, elevators: 4, gates: 6 },
    premium: { suites: 0, clubSeats: 0, fieldLevelClubs: 0 },
    amenities: { restroomFixturesPer1000: 9, concessionPosPer1000: 2.5, foodVariety: 3, kidsZones: 0 },
    entertainment: { boards: [{ type: 'endzone', areaSqFt: 2500 }], audioQuality: 4, standingSpaces: 1 },
    exterior: { facade: spec.facade, accentColor: '#8a1c1c', seatColor: '#355c7d' },
    existing: {
      id: spec.id, name: spec.name, builtYear: spec.builtYear, story: spec.story, archetype: spec.archetype,
      signatures: sigs, baseline: { bowl: structuredClone(bowl), facade: spec.facade },
    },
  };
  const n = normalizeDesign(d);
  // The baseline must match what actually got built after the snap rules.
  n.existing!.baseline.bowl = structuredClone(n.bowl);
  return n;
}

// ---- Heritage scoring and renovation pricing ----

export interface HeritageResult { score: number; kept: string[]; lost: string[] }

export function heritageScore(d: StadiumDesign, heightFt: number): HeritageResult | null {
  const ex = d.existing;
  if (!ex) return null;
  const kept: string[] = [];
  const lost: string[] = [];
  for (const s of ex.signatures) {
    let ok = false;
    switch (s.kind) {
      case 'facade': ok = d.exterior.facade === s.material; break;
      case 'open-end': ok = d.bowl.tiers.every((t) => !t.coverage[s.piece]); break;
      case 'max-height': ok = heightFt - (d.typology === 'sunken' ? d.sunkenDepthFt : 0) <= s.ft; break;
      case 'max-tiers': ok = d.bowl.tiers.length <= s.count; break;
      case 'oval': ok = d.bowl.cornerRadiusFt >= s.minRadiusFt; break;
      case 'sunken': ok = d.typology === 'sunken'; break;
      case 'parcel': ok = d.district.parcels.some((p) => p.id === s.parcelId && p.use === s.use); break;
      case 'orientation': ok = d.site.orientationDeg === s.deg; break;
    }
    (ok ? kept : lost).push(s.label);
  }
  const n = Math.max(ex.signatures.length, 1);
  return { score: Math.round(20 + (80 * kept.length) / n), kept, lost };
}

/** Which tiers are untouched from the venue as found (they cost a fraction of new construction). */
export function unchangedTiers(d: StadiumDesign): boolean[] {
  const base = d.existing?.baseline.bowl;
  if (!base) return d.bowl.tiers.map(() => false);
  const strip = (t: Bowl['tiers'][number]) => JSON.stringify({ ...t, id: '', name: '', vomitorySpacingFt: 0, concourseWidthFt: 0 });
  const bowlSame = base.sidelineClearanceFt === d.bowl.sidelineClearanceFt && base.endClearanceFt === d.bowl.endClearanceFt
    && base.cornerRadiusFt === d.bowl.cornerRadiusFt && base.frontRowHeightFt === d.bowl.frontRowHeightFt;
  let chainOk = bowlSame;
  return d.bowl.tiers.map((t, k) => {
    chainOk = chainOk && !!base.tiers[k] && strip(base.tiers[k]) === strip(t);
    return chainOk;
  });
}

/** Renovating a kept tier costs this share of building it new. */
export const RENOVATION_SHARE = 0.3;
