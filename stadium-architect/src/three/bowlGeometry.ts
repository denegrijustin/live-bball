import { BufferAttribute, BufferGeometry, Color } from 'three';
import { RAIL_HEIGHT_FT, SLAB_FT, type BowlLayout } from '../engine/bowl';
import { pointAt, pieceLength } from '../engine/geometry';
import type { Evaluation } from '../engine/evaluate';
import { PIECES, type Piece } from '../engine/types';
import { CONCRETE, CONCRETE_DARK, scoreColor } from './colors';

/**
 * Turns a bowl layout into low-poly geometry in the stadium's local frame: plan (x, y) at height h -> (x, h, -y).
 * Treads and risers are coloured per analysis cell (seat colour or sightline heatmap); triCell maps each triangle
 * back to its cell for click-to-sit picking (-1 = structure).
 */
export interface BowlMeshData {
  geometry: BufferGeometry;
  triCell: Int32Array;
}

class Builder {
  pos: number[] = [];
  col: number[] = [];
  cells: number[] = [];

  quad(a: number[], b: number[], c: number[], d: number[], color: Color, cell = -1) {
    this.tri(a, b, c, color, cell);
    this.tri(a, c, d, color, cell);
  }

  tri(a: number[], b: number[], c: number[], color: Color, cell: number) {
    this.pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.col.push(color.r, color.g, color.b);
    this.cells.push(cell);
  }

  build(): BowlMeshData {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return { geometry: g, triCell: Int32Array.from(this.cells) };
  }
}

const v = (x: number, h: number, y: number) => [x, h, -y];

export function buildBowlMesh(ev: Evaluation, mode: 'seats' | 'heatmap', seatColor: string, accent: string): BowlMeshData {
  const { layout, seats } = ev;
  const f = layout.front;
  const b = new Builder();
  const seat = new Color(seatColor);
  const seatAlt = seat.clone().multiplyScalar(0.86);
  const riserC = new Color(CONCRETE);
  const darkC = new Color(CONCRETE_DARK);
  const accentC = new Color(accent);
  const tmp = new Color();
  const cellIndex = new Map<string, number>();
  for (const c of layout.cells) cellIndex.set(`${c.tier}:${c.seg}:${c.row}`, c.id);

  for (const t of layout.tiers) {
    const T = t.tread;
    t.segments.forEach((seg, si) => {
      const P = (tt: number, off: number) => pointAt(f, seg.piece, tt, off);
      let prevFloor = t.frontFloorY;
      t.rows.forEach((r, ri) => {
        const id = cellIndex.get(`${t.index}:${si}:${ri}`) ?? -1;
        const a0 = P(seg.t0, r.frontOffset);
        const a1 = P(seg.t1, r.frontOffset);
        const b0 = P(seg.t0, r.frontOffset + T);
        const b1 = P(seg.t1, r.frontOffset + T);
        const color = mode === 'heatmap' && id >= 0
          ? scoreColor(seats[id].score, tmp).clone()
          : (ri + seg.j) % 2 === 0 ? seat : seatAlt;
        // Tread.
        b.quad(v(a0.x, r.floorY, a0.y), v(a1.x, r.floorY, a1.y), v(b1.x, r.floorY, b1.y), v(b0.x, r.floorY, b0.y), color, id);
        // Riser up from the row in front (the first row gets the fascia instead).
        if (ri > 0) {
          const rc = mode === 'heatmap' ? color.clone().multiplyScalar(0.7) : riserC;
          b.quad(v(a0.x, prevFloor, a0.y), v(a1.x, prevFloor, a1.y), v(a1.x, r.floorY, a1.y), v(a0.x, r.floorY, a0.y), rc, id);
        }
        prevFloor = r.floorY;
      });
      // Front fascia / field wall.
      const f0 = P(seg.t0, t.frontOffset);
      const f1 = P(seg.t1, t.frontOffset);
      const bottom = t.index === 0 ? 0 : t.soffitY;
      const top = t.frontFloorY + RAIL_HEIGHT_FT;
      b.quad(v(f0.x, bottom, f0.y), v(f1.x, bottom, f1.y), v(f1.x, top, f1.y), v(f0.x, top, f0.y), t.index === 0 ? darkC : accentC);
      // Rear parapet.
      const r0 = P(seg.t0, t.backOffset);
      const r1 = P(seg.t1, t.backOffset);
      b.quad(v(r0.x, t.backFloorY, r0.y), v(r1.x, t.backFloorY, r1.y), v(r1.x, t.topY, r1.y), v(r0.x, t.topY, r0.y), riserC);
      // Underside of upper tiers: slopes from the soffit at the front to under the last row.
      if (t.index > 0) {
        b.quad(v(f0.x, t.soffitY, f0.y), v(f1.x, t.soffitY, f1.y), v(r1.x, t.backFloorY - SLAB_FT, r1.y), v(r0.x, t.backFloorY - SLAB_FT, r0.y), darkC);
      } else {
        // Lower tier: close the underside down to the ground at the back.
        b.quad(v(r0.x, 0, r0.y), v(r1.x, 0, r1.y), v(r1.x, t.backFloorY, r1.y), v(r0.x, t.backFloorY, r0.y), darkC);
      }
    });
  }
  return b.build();
}

/** Concourse roofs and the outer facade ring. UVs run along the perimeter (u) and up the wall (v) for textures. */
export function buildShellGeometry(layout: BowlLayout): { facade: BufferGeometry; decks: BufferGeometry } {
  const f = layout.front;
  const fpos: number[] = [];
  const fuv: number[] = [];
  const dpos: number[] = [];
  const out = layout.outerOffset;
  let u = 0;
  for (const piece of PIECES) {
    const h = layout.facadeHeight[piece];
    const len = pieceLength(f, piece, out);
    const n = Math.max(1, Math.round(len / 24));
    const inner = innerDeckOffset(layout, piece);
    for (let j = 0; j < n; j++) {
      const t0 = j / n;
      const t1 = (j + 1) / n;
      const p0 = pointAt(f, piece, t0, out);
      const p1 = pointAt(f, piece, t1, out);
      const du = len / n / 32;
      const A = v(p0.x, 0, p0.y);
      const B = v(p1.x, 0, p1.y);
      const C = v(p1.x, h, p1.y);
      const D = v(p0.x, h, p0.y);
      fpos.push(...A, ...B, ...C, ...A, ...C, ...D);
      const vh = h / 16;
      fuv.push(u, 0, u + du, 0, u + du, vh, u, 0, u + du, vh, u, vh);
      u += du;
      // Deck from the inside edge to the facade at facade height.
      const q0 = pointAt(f, piece, t0, inner);
      const q1 = pointAt(f, piece, t1, inner);
      const E = v(q0.x, h, q0.y);
      const F = v(q1.x, h, q1.y);
      dpos.push(...E, ...F, ...C, ...E, ...C, ...D);
    }
  }
  const facade = new BufferGeometry();
  facade.setAttribute('position', new BufferAttribute(new Float32Array(fpos), 3));
  facade.setAttribute('uv', new BufferAttribute(new Float32Array(fuv), 2));
  facade.computeVertexNormals();
  const decks = new BufferGeometry();
  decks.setAttribute('position', new BufferAttribute(new Float32Array(dpos), 3));
  decks.computeVertexNormals();
  return { facade, decks };
}

function innerDeckOffset(layout: BowlLayout, piece: Piece): number {
  let back = -1;
  for (const t of layout.tiers) if (t.tier.coverage[piece]) back = Math.max(back, t.backOffset);
  return back >= 0 ? back : layout.outerOffset - 40;
}

/** Plan outline (local) of the front-row line, for the grass and the field-level walking area. */
export function frontOutline(layout: BowlLayout, offset = 0, perPiece = 8): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (const piece of PIECES) {
    const n = piece.length === 2 ? perPiece : 1;
    for (let j = 0; j < n; j++) {
      const p = pointAt(layout.front, piece, j / n, offset);
      pts.push({ x: p.x, y: p.y });
    }
  }
  return pts;
}
