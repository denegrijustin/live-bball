import type { BowlLayout } from './bowl';
import { pointAt } from './geometry';
import type { District } from './district';
import type { Piece } from './types';

/**
 * World space for the explorable district. Plan coordinates: x east, y north (ft). The stadium is built in its own
 * local frame (x along the field) and rotated so its long axis points along the site's orientation bearing.
 * Three.js uses (x, up, -y).
 */
export function stadiumRotation(orientationDeg: number): number {
  return ((90 - orientationDeg) * Math.PI) / 180;
}

export function localToWorld(lx: number, ly: number, rot: number): { x: number; y: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: lx * c - ly * s, y: lx * s + ly * c };
}

export function worldToLocal(wx: number, wy: number, rot: number): { x: number; y: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: wx * c + wy * s, y: -wx * s + wy * c };
}

/** Signed distance from a point to a rounded rectangle centred at the origin (negative inside). */
export function sdRoundedRect(x: number, y: number, A: number, B: number, R: number): number {
  const qx = Math.abs(x) - (A - R);
  const qy = Math.abs(y) - (B - R);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - R;
}

export interface Gate {
  piece: Piece;
  label: string;
  /** World plan position just outside the facade. */
  x: number;
  y: number;
}

const GATE_PIECES: [Piece, string][] = [['N', 'Gate A'], ['E', 'Gate B'], ['S', 'Gate C'], ['W', 'Gate D']];

export function stadiumGates(layout: BowlLayout, rot: number): Gate[] {
  return GATE_PIECES.map(([piece, label]) => {
    const p = pointAt(layout.front, piece, 0.5, layout.outerOffset + 12);
    const w = localToWorld(p.x, p.y, rot);
    return { piece, label, x: w.x, y: w.y };
  });
}

export interface Obstacle { x: number; y: number; w: number; h: number }

/** Buildings that block walking: mixed-use blocks and transit stations (with a margin for sidewalks). */
export function districtObstacles(d: District): Obstacle[] {
  const out: Obstacle[] = [];
  for (const p of d.parcels) {
    if (p.use === 'mixed-use' || p.use === 'transit') out.push({ x: p.x, y: p.y, w: p.w - 40, h: p.h - 40 });
  }
  return out;
}

export interface WalkWorld {
  layout: BowlLayout;
  rot: number;
  obstacles: Obstacle[];
  halfWidth: number;
  halfLength: number;
}

const BODY_RADIUS = 1.5;

/**
 * Keep a walker out of the stadium shell (outside) or on the field (inside), out of buildings and inside the district.
 * Returns the corrected world plan position.
 */
export function resolveWalk(world: WalkWorld, x: number, y: number, inside: boolean): { x: number; y: number } {
  const f = world.layout.front;
  const l = worldToLocal(x, y, world.rot);
  if (inside) {
    // On the field: stay inside the front-row line.
    const A = f.A0 - BODY_RADIUS;
    const B = f.B0 - BODY_RADIUS;
    const R = Math.max(1, f.R0 - BODY_RADIUS);
    const d = sdRoundedRect(l.x, l.y, A, B, R);
    if (d > 0) {
      const g = gradient(l.x, l.y, A, B, R);
      const back = localToWorld(l.x - g.x * d, l.y - g.y * d, world.rot);
      return back;
    }
    return { x, y };
  }
  let px = x;
  let py = y;
  const o = world.layout.outerOffset + BODY_RADIUS;
  const d = sdRoundedRect(l.x, l.y, f.A0 + o, f.B0 + o, f.R0 + o);
  if (d < 0) {
    const g = gradient(l.x, l.y, f.A0 + o, f.B0 + o, f.R0 + o);
    const out = localToWorld(l.x - g.x * d, l.y - g.y * d, world.rot);
    px = out.x;
    py = out.y;
  }
  for (const ob of world.obstacles) {
    const hw = ob.w / 2 + BODY_RADIUS;
    const hh = ob.h / 2 + BODY_RADIUS;
    const dx = px - ob.x;
    const dy = py - ob.y;
    if (Math.abs(dx) < hw && Math.abs(dy) < hh) {
      const pushX = hw - Math.abs(dx);
      const pushY = hh - Math.abs(dy);
      if (pushX < pushY) px += Math.sign(dx || 1) * pushX;
      else py += Math.sign(dy || 1) * pushY;
    }
  }
  px = Math.max(-world.halfWidth, Math.min(world.halfWidth, px));
  py = Math.max(-world.halfLength, Math.min(world.halfLength, py));
  return { x: px, y: py };
}

function gradient(x: number, y: number, A: number, B: number, R: number): { x: number; y: number } {
  const e = 0.01;
  const gx = sdRoundedRect(x + e, y, A, B, R) - sdRoundedRect(x - e, y, A, B, R);
  const gy = sdRoundedRect(x, y + e, A, B, R) - sdRoundedRect(x, y - e, A, B, R);
  const len = Math.hypot(gx, gy) || 1;
  return { x: gx / len, y: gy / len };
}

export function nearestGate(gates: Gate[], x: number, y: number, within = 45): Gate | null {
  let best: Gate | null = null;
  let bd = within;
  for (const g of gates) {
    const d = Math.hypot(g.x - x, g.y - y);
    if (d < bd) {
      bd = d;
      best = g;
    }
  }
  return best;
}
