import { DEG, clamp } from './curves';
import { type FrontLine, PIECE_KIND, pieceLength, pointAt } from './geometry';
import type { SportConfig } from './sports';
import { PIECES, type Bowl, type Piece, type SeatingTier } from './types';

/** Seated eye height above the tread (ft), about 1.15 m. */
export const EYE_HEIGHT_FT = 3.8;
/** Where the eye sits on the tread, as a fraction of the tread from its front edge. */
export const EYE_SETBACK = 0.6;
/** Height of the front rail / wall above the first row's tread (ft). */
export const RAIL_HEIGHT_FT = 2.75;
/** Structural depth of an upper tier's front edge (ft): its soffit sits this far below its first row. */
export const SLAB_FT = 4;
/** Rear walkway + parapet above the last row (ft). */
export const REAR_PARAPET_FT = 8;
/** Target cell width along a row (ft). One cell = one analysis bay of ~8-10 seats. */
export const CELL_TARGET_FT = 16;
/** Structural bay between support columns (ft). */
export const COLUMN_SPACING_FT = 36;
export const COLUMN_RADIUS_FT = 1.25;
/** Building-code rake limits (deg). */
export const MIN_RAKE_DEG = 10;
export const MAX_RAKE_DEG = 35;
/** Aisles: one 4 ft aisle every 20 seats. */
export const SEATS_BETWEEN_AISLES = 20;
export const AISLE_FT = 4;
export const VOM_WIDTH_FT = 8;
/** Outer structure band beyond the outermost concourse (ft). */
export const FACADE_DEPTH_FT = 10;

export interface RowProfile {
  index: number;
  /** Offset (ft) of the front edge of this row's tread from the front-row line. */
  frontOffset: number;
  /** Offset of the seated eye. */
  eyeOffset: number;
  floorY: number;
  eyeY: number;
  /** Riser height from the row in front (ft); 0 for the first row. */
  riser: number;
}

export interface Segment {
  piece: Piece;
  /** Index within the piece and count of segments on the piece. */
  j: number;
  n: number;
  t0: number;
  t1: number;
  tMid: number;
  section: number;
}

export interface Column {
  piece: Piece;
  t: number;
  offset: number;
  x: number;
  y: number;
  /** Height of the soffit it holds up. */
  topY: number;
}

export interface TierLayout {
  index: number;
  tier: SeatingTier;
  tread: number;
  frontOffset: number;
  backOffset: number;
  frontFloorY: number;
  backFloorY: number;
  topY: number;
  /** Underside of the front edge (ft); only meaningful for tiers above the first. */
  soffitY: number;
  rows: RowProfile[];
  segments: Segment[];
  columns: Column[];
  /** Length of the seated perimeter at the middle row (ft). */
  coveredLength: number;
  vomitories: number;
  /** Seats removed by vomitories + wheelchair platforms, as a fraction of gross. */
  lossFraction: number;
  capacity: number;
  /** Mean rake of the tier (deg). */
  meanRakeDeg: number;
}

export interface Cell {
  id: number;
  tier: number;
  seg: number;
  row: number;
  piece: Piece;
  tMid: number;
  /** Seats represented by this cell (fractional; capacity rounds the total). */
  seats: number;
  /** Eye position (plan x, y; height eyeY) and the outward normal. */
  x: number;
  y: number;
  nx: number;
  ny: number;
  eyeY: number;
  eyeOffset: number;
  section: number;
}

export interface BowlLayout {
  front: FrontLine;
  tiers: TierLayout[];
  cells: Cell[];
  capacity: number;
  /** Offset (ft) of the outer wall from the front-row line. */
  outerOffset: number;
  footprintHalfLength: number;
  footprintHalfWidth: number;
  heightFt: number;
  /** Facade height per piece. */
  facadeHeight: Record<Piece, number>;
}

export function frontLine(bowl: Bowl, sport: SportConfig): FrontLine {
  const A0 = sport.playHalfLength + bowl.endClearanceFt;
  const B0 = sport.playHalfWidth + bowl.sidelineClearanceFt;
  const R0 = clamp(bowl.cornerRadiusFt, 10, Math.min(A0, B0));
  return { A0, B0, R0 };
}

/**
 * Row-by-row section profile of one tier. With 'optimized' rake each riser is solved so the row keeps the target
 * C-value against the near sideline (the classic parabolic bowl): N_i = (C d_i + h_{i-1} T) / (d_i - T).
 */
export function tierProfile(
  tier: SeatingTier,
  frontOffset: number,
  frontFloorY: number,
  /** Horizontal distance from the front-row line to the design focus point (the near touchline). */
  focusInset: number,
  maxRakeDeg: number = MAX_RAKE_DEG,
): RowProfile[] {
  const T = tier.rowDepthIn / 12;
  const minN = T * Math.tan(MIN_RAKE_DEG * DEG);
  const maxN = T * Math.tan(maxRakeDeg * DEG);
  const constN = T * Math.tan(clamp(tier.rakeDeg, MIN_RAKE_DEG, maxRakeDeg) * DEG);
  const C = tier.targetCValueIn / 12;
  const rows: RowProfile[] = [];
  let floorY = frontFloorY;
  for (let i = 0; i < tier.rows; i++) {
    const fo = frontOffset + i * T;
    const eo = fo + EYE_SETBACK * T;
    let riser = 0;
    if (i > 0) {
      if (tier.rakeMode === 'optimized') {
        const d = focusInset + eo;
        const hPrev = rows[i - 1].eyeY;
        riser = clamp((C * d + hPrev * T) / Math.max(d - T, 1), minN, maxN);
      } else {
        riser = constN;
      }
      floorY += riser;
    }
    rows.push({ index: i, frontOffset: fo, eyeOffset: eo, floorY, eyeY: floorY + EYE_HEIGHT_FT, riser });
  }
  return rows;
}

/** Build the full bowl: tiers stacked with overhangs, rows, analysis cells, columns and capacity. */
export function buildBowl(bowl: Bowl, sport: SportConfig, maxRakeDeg: number = MAX_RAKE_DEG): BowlLayout {
  const front = frontLine(bowl, sport);
  const focusInset = bowl.sidelineClearanceFt;
  const tiers: TierLayout[] = [];
  const cells: Cell[] = [];
  let sectionCounter = 0;

  bowl.tiers.forEach((tier, k) => {
    const prev = tiers[k - 1];
    const T = tier.rowDepthIn / 12;
    const frontOffset = prev ? Math.max(prev.backOffset + tier.setbackFt - tier.overhangFt, prev.frontOffset + 2 * T) : 0;
    const frontFloorY = prev ? prev.backFloorY + tier.levelGapFt : bowl.frontRowHeightFt;
    const rows = tierProfile(tier, frontOffset, frontFloorY, focusInset, maxRakeDeg);
    const backOffset = frontOffset + tier.rows * T;
    const last = rows[rows.length - 1];
    const midOffset = (frontOffset + backOffset) / 2;

    // Segments around the ring.
    const segments: Segment[] = [];
    let covered = 0;
    sectionCounter = 0;
    for (const piece of PIECES) {
      if (!tier.coverage[piece]) continue;
      const len = pieceLength(front, piece, midOffset);
      covered += len;
      const n = Math.max(1, Math.round(len / CELL_TARGET_FT));
      for (let j = 0; j < n; j++) {
        const section = (k + 1) * 100 + 1 + Math.floor(sectionCounter / 3);
        segments.push({ piece, j, n, t0: j / n, t1: (j + 1) / n, tMid: (j + 0.5) / n, section });
        sectionCounter++;
      }
    }

    // Losses: vomitories cut through roughly the front 40% of rows, wheelchair platforms replace seats.
    const wFt = tier.seatWidthIn / 12;
    const aisleFactor = (SEATS_BETWEEN_AISLES * wFt) / (SEATS_BETWEEN_AISLES * wFt + AISLE_FT);
    const vomitories = covered > 0 ? Math.max(1, Math.floor(covered / tier.vomitorySpacingFt)) : 0;
    const gross = rowsGrossSeats(front, rows, segments, wFt) * aisleFactor;
    const vomRows = Math.max(1, Math.round(tier.rows * 0.4));
    const vomLoss = vomitories * (VOM_WIDTH_FT / wFt) * vomRows;
    const adaLoss = gross * (bowl.accessibleSeatPct / 100) * 0.5;
    const lossFraction = gross > 0 ? clamp((vomLoss + adaLoss) / gross, 0, 0.6) : 0;
    const seatFactor = aisleFactor * (1 - lossFraction);

    let capacity = 0;
    segments.forEach((seg, si) => {
      for (const r of rows) {
        const p = pointAt(front, seg.piece, seg.tMid, r.eyeOffset);
        const len = pieceLength(front, seg.piece, r.eyeOffset) / seg.n;
        const seats = (len / wFt) * seatFactor;
        capacity += seats;
        cells.push({
          id: cells.length, tier: k, seg: si, row: r.index, piece: seg.piece, tMid: seg.tMid, seats,
          x: p.x, y: p.y, nx: p.nx, ny: p.ny, eyeY: r.eyeY, eyeOffset: r.eyeOffset, section: seg.section,
        });
      }
    });

    // Columns: a column-supported tier stands on posts just behind its front edge, inside the tier below.
    const columns: Column[] = [];
    const soffitY = frontFloorY - SLAB_FT;
    if (prev && tier.support === 'columns') {
      const colOffset = frontOffset + 6;
      for (const piece of PIECES) {
        if (!tier.coverage[piece]) continue;
        const n = Math.max(1, Math.round(pieceLength(front, piece, colOffset) / COLUMN_SPACING_FT));
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n;
          const p = pointAt(front, piece, t, colOffset);
          columns.push({ piece, t, offset: colOffset, x: p.x, y: p.y, topY: soffitY + SLAB_FT * 0.5 });
        }
      }
    }

    const height = last.floorY - frontFloorY;
    const run = backOffset - frontOffset - T;
    tiers.push({
      index: k, tier, tread: T, frontOffset, backOffset, frontFloorY, backFloorY: last.floorY,
      topY: last.floorY + REAR_PARAPET_FT, soffitY, rows, segments, columns, coveredLength: covered,
      vomitories, lossFraction, capacity,
      meanRakeDeg: run > 0 ? Math.atan2(height, run) / DEG : 0,
    });
  });

  const outerOffset = tiers.reduce((m, t) => Math.max(m, t.backOffset + t.tier.concourseWidthFt), 0) + FACADE_DEPTH_FT;
  const facadeHeight = {} as Record<Piece, number>;
  for (const piece of PIECES) {
    let h = 35;
    for (const t of tiers) if (t.tier.coverage[piece]) h = Math.max(h, t.topY);
    facadeHeight[piece] = h;
  }
  const heightFt = tiers.reduce((m, t) => Math.max(m, t.topY), 0);
  return {
    front, tiers, cells,
    capacity: Math.round(tiers.reduce((s, t) => s + t.capacity, 0)),
    outerOffset,
    footprintHalfLength: front.A0 + outerOffset,
    footprintHalfWidth: front.B0 + outerOffset,
    heightFt,
    facadeHeight,
  };
}

function rowsGrossSeats(front: FrontLine, rows: RowProfile[], segments: Segment[], wFt: number): number {
  let s = 0;
  for (const seg of segments) for (const r of rows) s += pieceLength(front, seg.piece, r.eyeOffset) / seg.n / wFt;
  return s;
}

export function isSideline(piece: Piece): boolean {
  return PIECE_KIND[piece] === 'side';
}
