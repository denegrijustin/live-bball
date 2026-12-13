import type { Piece, PieceKind } from './types';

/**
 * Bowl plan geometry.
 *
 * The front-row line is a rounded rectangle with half-extents (A0, B0) and corner radius R0, centred on the field.
 * Plan coordinates: x along the field's long axis, y across it (y > 0 is the "north" sideline).
 * Every row behind it is the exact offset of that curve by distance D: half-extents (A0 + D, B0 + D), radius R0 + D.
 * Because offsets of a rounded rectangle are rounded rectangles, a perimeter parameter (piece, t) points in the same
 * outward normal direction at every offset, so rows, tiers and overhangs line up radially.
 */
export interface FrontLine {
  A0: number;
  B0: number;
  R0: number;
}

export interface PlanPoint {
  x: number;
  y: number;
  /** Outward unit normal. */
  nx: number;
  ny: number;
}

export const PIECE_KIND: Record<Piece, PieceKind> = {
  N: 'side', S: 'side', E: 'end', W: 'end', NE: 'corner', NW: 'corner', SE: 'corner', SW: 'corner',
};

const HALF_PI = Math.PI / 2;

/** Start angle of each corner arc (counter-clockwise pieces). */
const ARC_START: Partial<Record<Piece, number>> = { NW: HALF_PI, SW: Math.PI, SE: 1.5 * Math.PI, NE: 0 };

/** Point on the offset curve at offset D for perimeter parameter (piece, t in [0,1]). */
export function pointAt(f: FrontLine, piece: Piece, t: number, D: number): PlanPoint {
  const ax = f.A0 - f.R0; // half-length of the straight on N/S
  const by = f.B0 - f.R0; // half-length of the straight on E/W
  const r = f.R0 + D;
  switch (piece) {
    case 'N':
      return { x: ax * (1 - 2 * t), y: f.B0 + D, nx: 0, ny: 1 };
    case 'S':
      return { x: -ax * (1 - 2 * t), y: -(f.B0 + D), nx: 0, ny: -1 };
    case 'W':
      return { x: -(f.A0 + D), y: by * (1 - 2 * t), nx: -1, ny: 0 };
    case 'E':
      return { x: f.A0 + D, y: -by * (1 - 2 * t), nx: 1, ny: 0 };
    default: {
      const a0 = ARC_START[piece] as number;
      // NE runs 0 -> 90 deg but sits last in the CCW order (from E to N); others run start -> start + 90.
      const theta = a0 + t * HALF_PI;
      const c = arcCentre(piece, ax, by);
      const nx = Math.cos(theta);
      const ny = Math.sin(theta);
      return { x: c.x + r * nx, y: c.y + r * ny, nx, ny };
    }
  }
}

function arcCentre(piece: Piece, ax: number, by: number): { x: number; y: number } {
  switch (piece) {
    case 'NE': return { x: ax, y: by };
    case 'NW': return { x: -ax, y: by };
    case 'SW': return { x: -ax, y: -by };
    default: return { x: ax, y: -by }; // SE
  }
}

/** Length of a piece at offset D. */
export function pieceLength(f: FrontLine, piece: Piece, D: number): number {
  const kind = PIECE_KIND[piece];
  if (kind === 'side') return 2 * (f.A0 - f.R0);
  if (kind === 'end') return 2 * (f.B0 - f.R0);
  return HALF_PI * Math.max(0, f.R0 + D);
}

/** Full perimeter at offset D. */
export function perimeter(f: FrontLine, D: number): number {
  return 4 * (f.A0 - f.R0) + 4 * (f.B0 - f.R0) + 2 * Math.PI * (f.R0 + D);
}

/** Horizontal distance from a plan point to an axis-aligned rectangle of half-extents (a, b) (0 inside). */
export function distToRect(x: number, y: number, a: number, b: number): number {
  const dx = Math.max(Math.abs(x) - a, 0);
  const dy = Math.max(Math.abs(y) - b, 0);
  return Math.hypot(dx, dy);
}

/** Distance from point P to segment AB in the plane, and the projection parameter along AB (0..1). */
export function distPointSegment(
  px: number, py: number, ax: number, ay: number, bx: number, by: number,
): { d: number; u: number } {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const u = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2)) : 0;
  return { d: Math.hypot(ax + u * vx - px, ay + u * vy - py), u };
}
