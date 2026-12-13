import type { Era, StadiumDesign, Typology } from './types';

/**
 * Future technology catalogue and progression.
 *
 * Each technology belongs to an era, carries a real-world precedent or design-research rationale ("inspiration"),
 * a cost, and a set of effects. Effects are plain numbers that the pure engine reads: they change limits (snap rules),
 * per-seat sightline maths, or add bonuses to named pillar components. `phase` marks the build phase in which the
 * effect becomes fully live; techs from later phases can still be researched and are listed in the Tech Lab.
 */

export type TechCategory = 'seating' | 'structure' | 'boards' | 'experience' | 'operations' | 'sustainability' | 'typology';

export interface TechEffects {
  /** Overrides the maximum rake (deg). */
  maxRakeDeg?: number;
  /** Overrides the maximum overhang (ft). */
  maxOverhangFt?: number;
  /** Multiplies cantilever cost. */
  cantileverCostMult?: number;
  /** Feet the front rows may move in past the sport's minimum sideline clearance. */
  clearanceReductionFt?: number;
  /** Multiplies the obstruction penalty on every seat (AR overlays "see through" obstructions). */
  obstructionMult?: number;
  /** Added to every seat's distance score (zoom/replay tech makes far seats feel closer). */
  distanceBonus?: number;
  /** Multiplies the climate's cover need (seat-level climate control). */
  coverNeedMult?: number;
  /** Multiplies videoboard area. */
  boardAreaMult?: number;
  /** Boards stay fully visible from under overhangs. */
  boardsIgnoreOverhang?: boolean;
  /** Multiplies egress time. */
  egressMult?: number;
  /** Multiplies effective concourse area (less queuing = less crowding). */
  concourseMult?: number;
  /** Minimum fill rate (reconfigurable bowls shrink to the crowd). */
  fillFloor?: number;
  /** Multiplies seating bowl cost. */
  seatCostMult?: number;
  /** Bonus points on named components, e.g. { 'entertainment.audio': 20 }. */
  bonus?: Record<string, number>;
}

export interface TechDef {
  id: string;
  name: string;
  era: Era;
  category: TechCategory;
  blurb: string;
  inspiration: string;
  /** Flat cost ($) plus cost per seat ($). */
  flatCost: number;
  perSeatCost: number;
  /** Reputation needed to unlock in career/quick play (sandbox ignores this). */
  unlockRep: number;
  effects: TechEffects;
  /** Build phase in which the effect is fully simulated. */
  phase: 1 | 3 | 4;
  /** Techs that cannot be installed together. */
  excludes?: string[];
}

export const ERA_INFO: Record<Era, { name: string; tagline: string; unlockRep: number }> = {
  2026: { name: 'Today', tagline: 'Halo boards, ETFE, cashless concourses.', unlockRep: 0 },
  2032: { name: 'Near Future', tagline: 'Climate seats, frictionless everything, carbon-fibre structure.', unlockRep: 300 },
  2040: { name: 'Next Generation', tagline: 'Kinetic tiers, transparent LED, AR for every seat.', unlockRep: 900 },
  2055: { name: 'Visionary', tagline: 'Shape-shifting bowls, volumetric replays, floating venues.', unlockRep: 2000 },
};

export const TECH: TechDef[] = [
  // ---- 2026: Today ----
  {
    id: 'halo-board', name: '360° Halo Board', era: 2026, category: 'boards',
    blurb: 'A ring-shaped, double-sided centre-hung board every seat can see.',
    inspiration: 'Atlanta’s 63,000 sq ft halo (2017) and LA’s ~70,000 sq ft dual-sided “Infinity Screen” (2020).',
    flatCost: 45e6, perSeatCost: 0, unlockRep: 0, phase: 1,
    effects: { boardAreaMult: 4, boardsIgnoreOverhang: true, bonus: { 'entertainment.boards': 6 } },
  },
  {
    id: 'rail-seating', name: 'Rail Seating (safe standing)', era: 2026, category: 'seating',
    blurb: 'Fold-up seats with a rail per row: fans can stand safely, and the tier may rake steeper.',
    inspiration: 'European safe-standing sections and steep single-tier “walls” of home fans.',
    flatCost: 6e6, perSeatCost: 120, unlockRep: 0, phase: 1,
    effects: { maxRakeDeg: 37, bonus: { 'entertainment.noise': 8, 'entertainment.social': 12, 'comfort.width': -6 } },
  },
  {
    id: 'cashless', name: 'Cashless Concourses', era: 2026, category: 'operations',
    blurb: 'Mobile wallets and tap-to-pay everywhere. Lines move faster.',
    inspiration: 'Now standard across new venues; cashless and RFID payments keep growing.',
    flatCost: 4e6, perSeatCost: 0, unlockRep: 0, phase: 1,
    effects: { concourseMult: 1.15, bonus: { 'comfort.amenities': 6 } },
  },
  {
    id: 'etfe-canopy', name: 'ETFE Canopy Membranes', era: 2026, category: 'structure',
    blurb: 'Feather-light translucent cushions that cover seats without shading the grass.',
    inspiration: 'Translucent ETFE roof panels are now a common choice over moving roofs on new NFL buildings.',
    flatCost: 0, perSeatCost: 250, unlockRep: 60, phase: 3,
    effects: { bonus: { 'comfort.shade': 10, 'design.materials': 4 } },
  },

  // ---- 2032: Near Future ----
  {
    id: 'climate-seats', name: 'Climate-Controlled Seats', era: 2032, category: 'seating',
    blurb: 'Air delivered through riser vents under each seat: cool in summer, warm in winter.',
    inspiration: 'Seat-level cooling outlets in stadium risers, as tested in hot-climate tournament venues.',
    flatCost: 20e6, perSeatCost: 900, unlockRep: 300, phase: 1,
    effects: { coverNeedMult: 0.45, bonus: { 'comfort.shade': 6 } },
  },
  {
    id: 'frictionless', name: 'Frictionless Entry & Checkout', era: 2032, category: 'operations',
    blurb: 'Ticketless gates and walk-out food markets: no lines, no tills.',
    inspiration: 'Walk-through checkout markets and biometric/RFID entry pilots across major leagues.',
    flatCost: 25e6, perSeatCost: 0, unlockRep: 350, phase: 1,
    effects: { concourseMult: 1.35, egressMult: 0.9, bonus: { 'comfort.amenities': 14 } },
  },
  {
    id: 'carbon-cantilever', name: 'Carbon-Fibre Cantilevers', era: 2032, category: 'structure',
    blurb: 'Composite trusses let decks hang 85 ft over the tier below for less money.',
    inspiration: 'Lightweight composites are expected to drive adaptable, lighter stadium structures.',
    flatCost: 30e6, perSeatCost: 0, unlockRep: 420, phase: 1,
    effects: { maxOverhangFt: 85, cantileverCostMult: 0.65 },
  },
  {
    id: 'spatial-audio', name: 'Beam-Steered Spatial Audio', era: 2032, category: 'experience',
    blurb: 'Speaker arrays aim sound at each section: clear calls, no echo.',
    inspiration: 'Steerable line arrays already used in large arenas.',
    flatCost: 18e6, perSeatCost: 0, unlockRep: 380, phase: 1,
    effects: { bonus: { 'entertainment.audio': 28 } },
  },
  {
    id: 'solar-skin', name: 'Photovoltaic Skin', era: 2032, category: 'sustainability',
    blurb: 'Solar glass facade and canopy edge that powers game day.',
    inspiration: 'Solar, IoT and water sensors have cut venue energy and water use substantially in reported cases.',
    flatCost: 60e6, perSeatCost: 0, unlockRep: 450, phase: 1,
    effects: { bonus: { 'design.materials': 8, 'design.structure': 4 } },
  },

  // ---- 2040: Next Generation ----
  {
    id: 'kinetic-tiers', name: 'Kinetic Lower Tier', era: 2040, category: 'structure',
    blurb: 'The first 20 rows glide toward the field on rails for game day and back for concerts.',
    inspiration: 'Retractable/movable seating sections for multi-use venues, scaled up and automated.',
    flatCost: 120e6, perSeatCost: 0, unlockRep: 900, phase: 1,
    effects: { clearanceReductionFt: 14, bonus: { 'design.coherence': 4 } },
  },
  {
    id: 'transparent-led', name: 'Transparent Micro-LED Fascias', era: 2040, category: 'boards',
    blurb: 'See-through LED on every tier front and soffit: stats above every head, views uncut.',
    inspiration: 'Transparent LED film already used on glass facades.',
    flatCost: 55e6, perSeatCost: 0, unlockRep: 950, phase: 1,
    effects: { boardAreaMult: 1.6, boardsIgnoreOverhang: true, bonus: { 'design.materials': 3 } },
  },
  {
    id: 'ar-view', name: 'AR Seat View', era: 2040, category: 'experience',
    blurb: 'Lightweight AR glasses overlay stats and “see through” columns and overhangs.',
    inspiration: 'VR/AR overlays are widely forecast as part of the in-venue experience.',
    flatCost: 15e6, perSeatCost: 60, unlockRep: 1000, phase: 1,
    effects: { obstructionMult: 0.5, distanceBonus: 6, bonus: { 'entertainment.boards': 5 } },
  },
  {
    id: 'haptic-seats', name: 'Haptic Smart Seats', era: 2040, category: 'seating',
    blurb: 'Seats that rumble with the big hit and adapt their cushion and width.',
    inspiration: 'Smart seating with in-seat connectivity is a common forecast.',
    flatCost: 10e6, perSeatCost: 1400, unlockRep: 1100, phase: 1,
    effects: { bonus: { 'comfort.width': 10, 'entertainment.social': 6, 'entertainment.noise': 4 } },
  },
  {
    id: 'auto-shuttle', name: 'Autonomous Shuttle Loop', era: 2040, category: 'operations',
    blurb: 'Self-driving shuttles replace most parking: the lot becomes plazas and fan fests.',
    inspiration: 'Forecasts that self-driving drop-off removes the need for sprawling parking lots.',
    flatCost: 70e6, perSeatCost: 0, unlockRep: 1200, phase: 1,
    effects: { egressMult: 0.85, bonus: { 'design.site': 10, 'entertainment.tradition': 6 } },
  },

  // ---- 2055: Visionary ----
  {
    id: 'volumetric-replay', name: 'Volumetric Replay Field', era: 2055, category: 'boards',
    blurb: 'Drone-and-light-field projection replays the play in 3D above the field.',
    inspiration: 'Drone light shows and volumetric capture, combined into the venue itself.',
    flatCost: 140e6, perSeatCost: 0, unlockRep: 2000, phase: 1,
    effects: { boardsIgnoreOverhang: true, distanceBonus: 6, bonus: { 'entertainment.boards': 20 } },
  },
  {
    id: 'adaptive-bowl', name: 'Shape-Shifting Bowl', era: 2055, category: 'structure',
    blurb: 'Modular seating pods reconfigure overnight so the bowl is always full.',
    inspiration: '“Build less, adapt more”: modular systems that transform the venue for each event.',
    flatCost: 260e6, perSeatCost: 1500, unlockRep: 2300, phase: 1,
    effects: { fillFloor: 0.97, bonus: { 'design.coherence': 6 } },
  },
  {
    id: 'bio-concrete', name: 'Mycelium-Timber Hybrid Structure', era: 2055, category: 'sustainability',
    blurb: 'Grown and engineered-timber frame: lighter, cheaper, nearly carbon-negative.',
    inspiration: 'Reusing and adapting cuts a stadium’s largest environmental impact: its construction.',
    flatCost: 0, perSeatCost: 0, unlockRep: 2500, phase: 1,
    effects: { seatCostMult: 0.85, bonus: { 'design.materials': 6, 'design.structure': 6 } },
  },
];

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECH.map((t) => [t.id, t]));

export interface TypologyInfo {
  id: Typology;
  name: string;
  era: Era;
  phase: 1 | 3 | 4;
  blurb: string;
}

export const TYPOLOGIES: TypologyInfo[] = [
  { id: 'bowl', name: 'Classic Bowl', era: 2026, phase: 1, blurb: 'Stands built up from street level.' },
  { id: 'sunken', name: 'Sunken Bowl', era: 2026, phase: 1, blurb: 'Field dug below grade: fans enter mid-bowl, the building sits low in its city.' },
  { id: 'district', name: 'District Stadium', era: 2032, phase: 4, blurb: 'Wrapped by housing, offices and streets: the bowl hides inside a city block.' },
  { id: 'modular', name: 'Modular Venue', era: 2032, phase: 4, blurb: 'Demountable stands that grow, shrink or move to the next city.' },
  { id: 'tower', name: 'Vertical Stadium', era: 2040, phase: 4, blurb: 'Steep stacked tiers on a tiny urban lot: every deck hangs over the field.' },
  { id: 'floating', name: 'Floating Stadium', era: 2055, phase: 4, blurb: 'A pontoon bowl moored in the harbour; fans arrive by water.' },
];

/** Merge the effects of installed technologies. Multipliers multiply, bonuses add, limits take the max. */
export function techEffects(ids: readonly string[]): TechEffects {
  const fx: TechEffects = { bonus: {} };
  for (const id of ids) {
    const t = TECH_BY_ID[id];
    if (!t) continue;
    const e = t.effects;
    if (e.maxRakeDeg !== undefined) fx.maxRakeDeg = Math.max(fx.maxRakeDeg ?? 0, e.maxRakeDeg);
    if (e.maxOverhangFt !== undefined) fx.maxOverhangFt = Math.max(fx.maxOverhangFt ?? 0, e.maxOverhangFt);
    if (e.clearanceReductionFt !== undefined) fx.clearanceReductionFt = Math.max(fx.clearanceReductionFt ?? 0, e.clearanceReductionFt);
    if (e.fillFloor !== undefined) fx.fillFloor = Math.max(fx.fillFloor ?? 0, e.fillFloor);
    for (const k of ['cantileverCostMult', 'obstructionMult', 'coverNeedMult', 'boardAreaMult', 'egressMult', 'concourseMult', 'seatCostMult'] as const) {
      if (e[k] !== undefined) fx[k] = (fx[k] ?? 1) * (e[k] as number);
    }
    if (e.distanceBonus) fx.distanceBonus = (fx.distanceBonus ?? 0) + e.distanceBonus;
    if (e.boardsIgnoreOverhang) fx.boardsIgnoreOverhang = true;
    for (const [k, v] of Object.entries(e.bonus ?? {})) fx.bonus![k] = (fx.bonus![k] ?? 0) + v;
  }
  return fx;
}

export function techCost(d: StadiumDesign, capacity: number): number {
  return d.tech.reduce((s, id) => {
    const t = TECH_BY_ID[id];
    return t ? s + t.flatCost + t.perSeatCost * capacity : s;
  }, 0);
}

/** Can this tech be installed in this design, given the player's reputation? */
export function techAvailable(t: TechDef, d: StadiumDesign, reputation: number): { ok: boolean; reason?: string } {
  if (t.era > d.era) return { ok: false, reason: `Needs the ${t.era} era` };
  if (d.mode !== 'sandbox' && reputation < t.unlockRep) return { ok: false, reason: `Unlocks at ${t.unlockRep} reputation` };
  return { ok: true };
}

export function typologyAvailable(t: TypologyInfo, d: StadiumDesign): { ok: boolean; reason?: string } {
  if (t.era > d.era) return { ok: false, reason: `Needs the ${t.era} era` };
  if (t.phase > 1) return { ok: false, reason: 'Arrives in a later build phase' };
  return { ok: true };
}

// ---- Progression ----

export interface Profile {
  reputation: number;
  commissions: number;
  bestOverall: number;
  /** Highest era reached. */
  era: Era;
}

export const NEW_PROFILE: Profile = { reputation: 0, commissions: 0, bestOverall: 0, era: 2026 };

/** Reputation awarded for delivering a design: rewards quality steeply, with a small bonus for staying on budget. */
export function reputationFor(overall: number, onBudget: boolean): number {
  const base = Math.max(0, overall - 40);
  return Math.round(base * base * 0.12 + (onBudget ? 15 : 0));
}

export function eraForReputation(rep: number): Era {
  const eras = Object.entries(ERA_INFO) as unknown as [string, { unlockRep: number }][];
  let best: Era = 2026;
  for (const [e, info] of eras) if (rep >= info.unlockRep) best = Math.max(best, Number(e)) as Era;
  return best;
}
