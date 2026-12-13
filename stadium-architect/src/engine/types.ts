// Stadium Architect data model.
// Everything here is plain JSON-serialisable data: a StadiumDesign is what gets saved, shared and undone.
// Units: feet for lengths, inches for seat width / row depth / C-values (as fans and codes talk about them),
// degrees for angles, US dollars for money.

import type { District } from './district';
import type { ExistingVenue } from './existing';

export type SportId = 'nfl' | 'cfb' | 'mlb' | 'nhl';
export type MarketLevel = 'small' | 'mid' | 'marquee';
export type SiteType = 'urban' | 'campus' | 'suburban' | 'waterfront';
export type Climate = 'temperate' | 'hot-dry' | 'hot-humid' | 'cold' | 'rainy' | 'coastal-mild';
export type CityCharacter = 'historic' | 'modern' | 'industrial' | 'rustic' | 'coastal';
export type FacadeMaterial = 'brick' | 'glass' | 'steel' | 'timber' | 'stone';
export type Philosophy = 'balanced' | 'purist' | 'fan' | 'revenue';
export type GameMode = 'sandbox' | 'quick';
/** Technology era of a commission. Later eras unlock future tech and new stadium types. */
export type Era = 2026 | 2032 | 2040 | 2055;
export const ERAS: readonly Era[] = [2026, 2032, 2040, 2055];
/**
 * Stadium typology. 'bowl' and 'sunken' are buildable in Phase 1; the others are era-gated future types whose
 * rules are defined in tech.ts and arrive with later phases.
 */
export type Typology = 'bowl' | 'sunken' | 'tower' | 'floating' | 'modular' | 'district';

/** The eight perimeter pieces of the bowl, counter-clockwise from the north sideline. */
export type Piece = 'N' | 'NW' | 'W' | 'SW' | 'S' | 'SE' | 'E' | 'NE';
export const PIECES: readonly Piece[] = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
export type PieceKind = 'side' | 'end' | 'corner';
export type Coverage = Record<Piece, boolean>;

export interface Site {
  seed: number;
  cityName: string;
  teamName: string;
  type: SiteType;
  climate: Climate;
  character: CityCharacter;
  /** Lot size (ft). The footprint must fit inside. */
  lotLengthFt: number;
  lotWidthFt: number;
  /** Height limit from zoning (ft). */
  maxHeightFt: number;
  /** Compass bearing of the field's long axis, 0 = north-south. Snaps to 15 degree steps. */
  orientationDeg: number;
}

export type RakeMode = 'constant' | 'optimized';
export type SupportStyle = 'cantilever' | 'columns';

export interface SeatingTier {
  id: string;
  name: string;
  rows: number;
  /** Tread / row depth, inches (30-40): legroom. */
  rowDepthIn: number;
  /** Seat width, inches (18-24). */
  seatWidthIn: number;
  /** 'constant' = one rake angle; 'optimized' = risers computed row by row to hold a target C-value. */
  rakeMode: RakeMode;
  rakeDeg: number;
  targetCValueIn: number;
  /** Horizontal gap (ft) between the back of the tier below and this tier's front, before overhang. Tier 1: unused. */
  setbackFt: number;
  /** How far (ft) this tier's front projects back over the tier below. Tier 1: always 0. */
  overhangFt: number;
  /** Vertical gap (ft) between the last row of the tier below and this tier's front row floor (concourse, suites). */
  levelGapFt: number;
  /** How this tier is held up. Columns are cheap but stand in the tier below. */
  support: SupportStyle;
  coverage: Coverage;
  /** Spacing (ft) of vomitories / stair entries along the tier. Closer = faster exits, fewer seats. */
  vomitorySpacingFt: number;
  /** Width (ft) of the concourse that serves this tier. */
  concourseWidthFt: number;
}

export interface Bowl {
  /** Gap from the sideline to the front of the stands (team benches live here). */
  sidelineClearanceFt: number;
  /** Gap from the end line to the front of the stands. */
  endClearanceFt: number;
  /** Corner radius of the front-row line: small = boxy, large = oval. */
  cornerRadiusFt: number;
  /** Height of the first row's floor above the field (a raised first row sees over the sideline). */
  frontRowHeightFt: number;
  /** Share of seats that are wheelchair + companion positions (%). */
  accessibleSeatPct: number;
  tiers: SeatingTier[];
}

// ---- Later-phase layers. Present in the model now so saved designs stay compatible. ----
export type RoofType = 'open' | 'canopy' | 'fixed' | 'retractable' | 'translucent';
export interface Roof { type: RoofType; coveragePct: number }
export interface Concourses { openToBowl: boolean; ramps: number; elevators: number; gates: number }
export interface Premium { suites: number; clubSeats: number; fieldLevelClubs: number }
export interface Amenities {
  /** Restroom fixtures per 1,000 fans (Phase 1 uses the auto package). */
  restroomFixturesPer1000: number;
  /** Concession points of sale per 1,000 fans. */
  concessionPosPer1000: number;
  foodVariety: number; // 1-10
  kidsZones: number;
}
export type BoardType = 'endzone' | 'centerhung' | 'ribbon' | 'halo';
export interface Videoboard { type: BoardType; areaSqFt: number }
export interface Entertainment { boards: Videoboard[]; audioQuality: number; standingSpaces: number }

export interface Exterior {
  facade: FacadeMaterial;
  accentColor: string;
  seatColor: string;
}

export interface StadiumDesign {
  version: 1;
  id: string;
  name: string;
  sport: SportId;
  level: MarketLevel;
  mode: GameMode;
  /** Budget in dollars; null = unlimited (sandbox). */
  budget: number | null;
  site: Site;
  era: Era;
  typology: Typology;
  /** Depth (ft) of the field below street level for a 'sunken' bowl. */
  sunkenDepthFt: number;
  /** Installed technologies (ids from tech.ts). */
  tech: string[];
  /** The explorable plot around the stadium: streets, plazas, lots, transit, blocks. */
  district: District;
  bowl: Bowl;
  roof: Roof;
  concourses: Concourses;
  premium: Premium;
  amenities: Amenities;
  entertainment: Entertainment;
  exterior: Exterior;
  /** Set when the commission started from an existing venue (renovation). */
  existing: ExistingVenue | null;
}
