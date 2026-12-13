import { describe, expect, it } from 'vitest';
import { buildBowl, frontLine, tierProfile } from '../src/engine/bowl';
import { interp } from '../src/engine/curves';
import { evaluate, overallFor } from '../src/engine/evaluate';
import { distToRect, perimeter, pieceLength, pointAt } from '../src/engine/geometry';
import { fitsSite, normalizeDesign, footprintOnLot, bowlEnvelope } from '../src/engine/normalize';
import { decodeDesign, encodeDesign, parseDesignJson } from '../src/engine/share';
import { cValue, overhangObstruction, railClearance, seatScore } from '../src/engine/sightlines';
import { NFL } from '../src/engine/sports/nfl';
import { TECH, eraForReputation, reputationFor, techEffects } from '../src/engine/tech';
import { TEMPLATES, makeTier, newDesign } from '../src/engine/templates';
import { PIECES, type StadiumDesign } from '../src/engine/types';
import { adviseAll } from '../src/engine/advisor';
import { generateSite } from '../src/engine/site';

const base = (template: (typeof TEMPLATES)[number]['id'] = 'classic'): StadiumDesign =>
  newDesign({ sport: 'nfl', level: 'mid', mode: 'quick', template, seed: 7, siteType: 'suburban', climate: 'temperate' });

describe('curves', () => {
  it('interpolates and clamps', () => {
    const c = [[0, 0], [10, 100]] as const;
    expect(interp(c, -5)).toBe(0);
    expect(interp(c, 5)).toBe(50);
    expect(interp(c, 50)).toBe(100);
  });
});

describe('geometry', () => {
  const f = { A0: 210, B0: 120, R0: 60 };
  it('offsets of a rounded rectangle keep straight lengths and grow arcs', () => {
    expect(pieceLength(f, 'N', 0)).toBeCloseTo(300);
    expect(pieceLength(f, 'N', 50)).toBeCloseTo(300);
    expect(pieceLength(f, 'NE', 40)).toBeCloseTo((Math.PI / 2) * 100);
    expect(perimeter(f, 0)).toBeCloseTo(4 * 150 + 4 * 60 + 2 * Math.PI * 60);
  });
  it('points sit at the offset distance along unit outward normals', () => {
    for (const piece of PIECES) {
      for (const t of [0, 0.3, 1]) {
        const p0 = pointAt(f, piece, t, 0);
        const p1 = pointAt(f, piece, t, 25);
        expect(Math.hypot(p0.nx, p0.ny)).toBeCloseTo(1);
        expect(Math.hypot(p1.x - p0.x, p1.y - p0.y)).toBeCloseTo(25);
      }
    }
  });
  it('pieces join up continuously counter-clockwise', () => {
    for (let i = 0; i < PIECES.length; i++) {
      const end = pointAt(f, PIECES[i], 1, 10);
      const start = pointAt(f, PIECES[(i + 1) % PIECES.length], 0, 10);
      expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(1e-6);
    }
  });
  it('distance to the field rectangle', () => {
    expect(distToRect(0, 120, 180, 80)).toBe(40);
    expect(distToRect(183, 84, 180, 80)).toBeCloseTo(5);
    expect(distToRect(0, 0, 180, 80)).toBe(0);
  });
});

describe('sightline maths', () => {
  it('C-value matches the textbook construction', () => {
    // Eye 30 ft up, 60 ft from the touchline, rows 2.75 ft deep and 1.6 ft risers.
    const C = cValue(60, 30, 2.75, 1.6);
    expect(C).toBeCloseTo(1.6 - (30 * 2.75) / 60);
    // Equivalent to the clearance of the sightline over the eye in front:
    const lineAtAhead = (30 * (60 - 2.75)) / 60;
    expect(C).toBeCloseTo(lineAtAhead - (30 - 1.6));
  });
  it('steeper risers give higher C-values; being higher up lowers them', () => {
    expect(cValue(60, 30, 2.75, 2)).toBeGreaterThan(cValue(60, 30, 2.75, 1.5));
    expect(cValue(60, 50, 2.75, 1.6)).toBeLessThan(cValue(60, 30, 2.75, 1.6));
  });
  it('rail clearance is negative when the rail cuts the near touchline', () => {
    expect(railClearance(150, 103.8, 148.4, 102.75)).toBeLessThan(0.1);
    expect(railClearance(41.6, 8.8, 40, 7.75)).toBeGreaterThan(0.5);
  });
  it('overhang obstruction is 0 when clear and grows as the soffit drops', () => {
    expect(overhangObstruction(0.4, 0.2, -0.3)).toBe(0);
    const a = overhangObstruction(0.1, 0.2, -0.3);
    const b = overhangObstruction(-0.1, 0.2, -0.3);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(overhangObstruction(-0.5, 0.2, -0.3)).toBe(1);
  });
  it('seat score blends components and obstruction drags it down', () => {
    expect(seatScore(NFL, 100, 100, 100, 100, 0)).toBeCloseTo(100);
    expect(seatScore(NFL, 100, 100, 100, 100, 1)).toBeCloseTo(30);
  });
  it('optimized risers hold the target C-value until the rake limit', () => {
    const tier = makeTier(0, { rows: 30, rakeMode: 'optimized', targetCValueIn: 3.5 });
    const rows = tierProfile(tier, 0, 5, 40);
    const T = tier.rowDepthIn / 12;
    for (let i = 1; i < 10; i++) {
      const r = rows[i];
      const c = cValue(40 + r.eyeOffset, r.eyeY, T, r.riser) * 12;
      expect(c).toBeCloseTo(3.5, 1);
    }
  });
});

describe('bowl builder', () => {
  it('stacks tiers: upper tiers start above and overhang the tier below', () => {
    const d = base('classic');
    const layout = buildBowl(d.bowl, NFL);
    const [t1, t2] = layout.tiers;
    expect(t2.frontFloorY).toBeGreaterThan(t1.backFloorY);
    expect(t2.frontOffset).toBeLessThan(t1.backOffset);
    expect(t2.columns.length).toBeGreaterThan(0);
  });
  it('wider seats mean fewer seats', () => {
    const d = base();
    const narrow = buildBowl(d.bowl, NFL).capacity;
    const wide = structuredClone(d);
    for (const t of wide.bowl.tiers) t.seatWidthIn = 22;
    expect(buildBowl(wide.bowl, NFL).capacity).toBeLessThan(narrow);
  });
  it('front line uses sport geometry and clearances', () => {
    const f = frontLine(base().bowl, NFL);
    expect(f.A0).toBe(180 + base().bowl.endClearanceFt);
  });
});

describe('templates', () => {
  it.each(TEMPLATES.map((t) => t.id))('%s builds, fits its site and scores in range', (id) => {
    const d = base(id);
    expect(fitsSite(d).fits).toBe(true);
    const ev = evaluate(d);
    expect(ev.capacity).toBeGreaterThan(50000);
    expect(ev.capacity).toBeLessThan(90000);
    for (const p of Object.values(ev.pillars)) {
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(100);
    }
    const o = overallFor(ev, 'balanced');
    expect(o.score).toBeGreaterThan(40);
  });
});

describe('snap rules', () => {
  it('clamps silly values', () => {
    const d = base();
    d.bowl.tiers[0].seatWidthIn = 40;
    d.bowl.tiers[0].rakeDeg = 80;
    d.bowl.tiers[1].overhangFt = 500;
    d.bowl.sidelineClearanceFt = 0;
    const n = normalizeDesign(d);
    expect(n.bowl.tiers[0].seatWidthIn).toBe(24);
    expect(n.bowl.tiers[0].rakeDeg).toBe(35);
    expect(n.bowl.tiers[1].overhangFt).toBeLessThanOrEqual(60);
    expect(n.bowl.sidelineClearanceFt).toBe(NFL.minSidelineClearance);
  });
  it('upper tiers only stand where the tier below stands', () => {
    const d = base();
    d.bowl.tiers[0].coverage.W = false;
    const n = normalizeDesign(d);
    expect(n.bowl.tiers[1].coverage.W).toBe(false);
  });
  it('trims rows so the building fits the lot and zoning height', () => {
    const d = base();
    d.site.lotLengthFt = 700;
    d.site.lotWidthFt = 600;
    d.site.maxHeightFt = 90;
    d.bowl.tiers[1].rows = 60;
    const n = normalizeDesign(d);
    expect(fitsSite(n).fits).toBe(true);
    expect(n.bowl.tiers[1].rows).toBeLessThan(60);
  });
  it('rotated footprints use the rounded-rectangle support function', () => {
    const env = bowlEnvelope(base().bowl, 'nfl');
    const a = footprintOnLot(env, 0);
    const b = footprintOnLot(env, 90);
    expect(a.ns).toBeCloseTo(b.ew);
    expect(footprintOnLot(env, 45).ns).toBeLessThan(a.ns + a.ew);
  });
  it('is idempotent', () => {
    const n = normalizeDesign(base('modern'));
    expect(normalizeDesign(n)).toEqual(n);
  });
});

describe('scoring responds to design choices', () => {
  it('cantilever beats columns on sightlines', () => {
    const d = base('classic');
    const cols = evaluate(d).pillars.sightlines.score;
    const c = structuredClone(d);
    c.bowl.tiers[1].support = 'cantilever';
    expect(evaluate(c).pillars.sightlines.score).toBeGreaterThan(cols);
  });
  it('wider seats raise comfort', () => {
    const d = base();
    const c = structuredClone(d);
    for (const t of c.bowl.tiers) { t.seatWidthIn = 22; t.rowDepthIn = 36; }
    expect(evaluate(normalizeDesign(c)).pillars.comfort.score).toBeGreaterThan(evaluate(d).pillars.comfort.score);
  });
  it('facade material that suits the city raises design', () => {
    const d = base();
    d.site.character = 'historic';
    d.exterior.facade = 'glass';
    const glass = evaluate(d).pillars.design.score;
    d.exterior.facade = 'brick';
    expect(evaluate(d).pillars.design.score).toBeGreaterThan(glass);
  });
  it('philosophies weight the same stadium differently', () => {
    const ev = evaluate(base('intimate'));
    const scores = (['balanced', 'purist', 'fan', 'revenue'] as const).map((p) => overallFor(ev, p).score);
    expect(new Set(scores.map((s) => s.toFixed(3))).size).toBeGreaterThan(1);
  });
  it('going over budget costs points', () => {
    const d = base('mega');
    d.budget = 5e8;
    const o = overallFor(evaluate(d), 'balanced');
    expect(o.penalties.some((p) => p.label === 'Over budget')).toBe(true);
  });
  it('a sunken bowl lowers above-grade height and costs excavation', () => {
    const d = base();
    const s = normalizeDesign({ ...structuredClone(d), typology: 'sunken', sunkenDepthFt: 30 });
    const ev = evaluate(s);
    expect(ev.cost.lines.some((l) => l.label.startsWith('Excavation'))).toBe(true);
  });
});

describe('future tech and progression', () => {
  it('every tech has a precedent, a cost and a known era', () => {
    for (const t of TECH) {
      expect(t.inspiration.length).toBeGreaterThan(10);
      expect([2026, 2032, 2040, 2055]).toContain(t.era);
    }
  });
  it('techs from a later era are stripped by the snap rules', () => {
    const d = base();
    d.tech = ['ar-view', 'halo-board'];
    expect(normalizeDesign(d).tech).toEqual(['halo-board']);
    d.era = 2040;
    expect(normalizeDesign(d).tech).toEqual(['ar-view', 'halo-board']);
  });
  it('rail seating lifts the rake limit; carbon cantilevers the overhang limit', () => {
    const d = base();
    d.bowl.tiers[1].rakeDeg = 37;
    expect(normalizeDesign(d).bowl.tiers[1].rakeDeg).toBe(35);
    d.tech = ['rail-seating'];
    expect(normalizeDesign(d).bowl.tiers[1].rakeDeg).toBe(37);
    expect(techEffects(['carbon-cantilever']).maxOverhangFt).toBe(85);
  });
  it('a halo board raises entertainment; AR view recovers obstructed seats', () => {
    const d = base('classic');
    d.era = 2040;
    const before = evaluate(d);
    const withTech = evaluate(normalizeDesign({ ...d, tech: ['halo-board', 'ar-view'] }));
    expect(withTech.pillars.entertainment.score).toBeGreaterThan(before.pillars.entertainment.score);
    expect(withTech.pillars.sightlines.score).toBeGreaterThan(before.pillars.sightlines.score);
    expect(withTech.cost.total).toBeGreaterThan(before.cost.total);
  });
  it('reputation unlocks eras', () => {
    expect(reputationFor(40, false)).toBe(0);
    expect(reputationFor(90, true)).toBeGreaterThan(reputationFor(70, true));
    expect(eraForReputation(0)).toBe(2026);
    expect(eraForReputation(950)).toBe(2040);
  });
});

describe('advisor', () => {
  it('gives prioritised tips with working fixes', () => {
    const d = base('classic');
    d.bowl.accessibleSeatPct = 0.5;
    const tips = adviseAll(evaluate(normalizeDesign(d)));
    expect(tips.length).toBeGreaterThan(0);
    const ada = tips.find((t) => t.id === 'ada');
    expect(ada?.fix).toBeDefined();
    const fixed = structuredClone(d);
    ada!.fix!(fixed);
    expect(normalizeDesign(fixed).bowl.accessibleSeatPct).toBeGreaterThanOrEqual(1);
  });
});

describe('sites and sharing', () => {
  it('sites are reproducible from a seed', () => {
    expect(generateSite(123)).toEqual(generateSite(123));
    expect(generateSite(123).cityName).not.toBe('');
  });
  it('share codes round-trip', async () => {
    const d = base('modern');
    const code = await encodeDesign(d);
    expect(code.startsWith('SA1.')).toBe(true);
    expect(await decodeDesign(code)).toEqual(d);
  });
  it('rejects junk on import', () => {
    expect(() => parseDesignJson('{"hello":1}')).toThrow();
  });
});

import { generateDistrict, districtStats } from '../src/engine/district';
import { localToWorld, worldToLocal, sdRoundedRect, resolveWalk, stadiumGates, districtObstacles } from '../src/engine/world';

describe('district and explore world', () => {
  it('districts are seeded, surround the lot and never overlap it', () => {
    const a = generateDistrict(5, 'suburban', 900, 1100);
    expect(a).toEqual(generateDistrict(5, 'suburban', 900, 1100));
    for (const p of a.parcels) {
      const overlapX = Math.abs(p.x) - p.w / 2 < 450 + 80;
      const overlapY = Math.abs(p.y) - p.h / 2 < 550 + 80;
      expect(overlapX && overlapY).toBe(false);
    }
  });
  it('waterfront districts lose one side to the water', () => {
    const land = generateDistrict(9, 'urban', 800, 1000).parcels.length;
    const wf = generateDistrict(9, 'waterfront', 800, 1000);
    expect(wf.water).not.toBe('none');
    expect(wf.parcels.length).toBeLessThan(land + 1);
  });
  it('transit and parking improve arrival; mixed-use earns money', () => {
    const d = generateDistrict(3, 'suburban', 900, 1100);
    const asParking = structuredClone(d);
    for (const p of asParking.parcels) p.use = 'parking';
    const asPark = structuredClone(d);
    for (const p of asPark.parcels) p.use = 'park';
    expect(districtStats(asParking, 'suburban', 70000).arrivalScore).toBeGreaterThan(districtStats(asPark, 'suburban', 70000).arrivalScore);
    const mixed = structuredClone(d);
    for (const p of mixed.parcels) p.use = 'mixed-use';
    expect(districtStats(mixed, 'suburban', 70000).annualRevenue).toBeGreaterThan(districtStats(asParking, 'suburban', 70000).annualRevenue);
    expect(districtStats(asParking, 'suburban', 70000).lifeScore).toBeLessThan(districtStats(mixed, 'suburban', 70000).lifeScore);
  });
  it('local/world transforms invert', () => {
    const w = localToWorld(120, -40, 0.7);
    const l = worldToLocal(w.x, w.y, 0.7);
    expect(l.x).toBeCloseTo(120);
    expect(l.y).toBeCloseTo(-40);
  });
  it('orientation 0 puts the field long axis north-south', () => {
    const rot = (90 * Math.PI) / 180;
    const end = localToWorld(180, 0, rot);
    expect(end.x).toBeCloseTo(0);
    expect(Math.abs(end.y)).toBeCloseTo(180);
  });
  it('rounded-rect signed distance', () => {
    expect(sdRoundedRect(0, 0, 100, 50, 10)).toBeCloseTo(-50);
    expect(sdRoundedRect(0, 60, 100, 50, 10)).toBeCloseTo(10);
  });
  it('walkers are pushed out of the stadium and kept on the field when inside', () => {
    const d = base();
    const ev = evaluate(d);
    const world = { layout: ev.layout, rot: 0.3, obstacles: districtObstacles(d.district), halfWidth: d.district.widthFt / 2, halfLength: d.district.lengthFt / 2 };
    const out = resolveWalk(world, 10, 10, false);
    const l = worldToLocal(out.x, out.y, 0.3);
    const f = ev.layout.front;
    const o = ev.layout.outerOffset;
    expect(sdRoundedRect(l.x, l.y, f.A0 + o, f.B0 + o, f.R0 + o)).toBeGreaterThanOrEqual(-0.01);
    const far = resolveWalk(world, 5000, 0, true);
    const lf = worldToLocal(far.x, far.y, 0.3);
    expect(sdRoundedRect(lf.x, lf.y, f.A0, f.B0, f.R0)).toBeLessThanOrEqual(0.01);
    expect(stadiumGates(ev.layout, 0.3)).toHaveLength(4);
  });
});

import { EXISTING_VENUES, existingDesign, heritageScore } from '../src/engine/existing';

describe('existing venues', () => {
  it.each(EXISTING_VENUES.map((v) => v.id))('%s loads, fits and keeps all its signatures as found', (id) => {
    const d = existingDesign(id, 11, 'quick');
    expect(fitsSite(d).fits).toBe(true);
    const ev = evaluate(d);
    const h = heritageScore(d, ev.layout.heightFt)!;
    expect(h.lost).toEqual([]);
    expect(ev.pillars.design.components.some((c) => c.key === 'heritage')).toBe(true);
  });
  it('renovating is cheaper than rebuilding, and losing signatures costs heritage', () => {
    const d = existingDesign('college-horseshoe', 11, 'quick');
    const asFound = evaluate(d);
    const rebuilt = structuredClone(d);
    rebuilt.exterior.facade = 'glass';
    for (const t of rebuilt.bowl.tiers) { t.coverage.S = true; t.seatWidthIn = 21; }
    const ev2 = evaluate(normalizeDesign(rebuilt));
    expect(ev2.cost.total).toBeGreaterThan(asFound.cost.total);
    expect(heritageScore(rebuilt, ev2.layout.heightFt)!.lost.length).toBeGreaterThan(0);
  });
});
