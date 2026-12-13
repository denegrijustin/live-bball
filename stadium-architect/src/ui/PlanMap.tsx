import { useEffect, useRef } from 'react';
import { useStore } from '../state/store';
import type { Evaluation } from '../engine/evaluate';
import { districtStreets, USES } from '../engine/district';
import { pointAt } from '../engine/geometry';
import { localToWorld, stadiumRotation } from '../engine/world';
import { scoreCss } from '../three/colors';

interface Props {
  mode: 'district' | 'heatmap';
  size: number;
  ev?: Evaluation;
  player?: { x: number; y: number; yaw: number } | null;
  onPickParcel?: (id: string) => void;
  selectedParcel?: string | null;
}

/** Top-down plan (north up). District mode shows the whole plot; heatmap mode zooms to the bowl. */
export function PlanMap({ mode, size, ev: evProp, player, onPickParcel, selectedParcel }: Props) {
  const storeEv = useStore((s) => s.ev);
  const ev = evProp ?? storeEv;
  const ref = useRef<HTMLCanvasElement>(null);
  const d = ev.design;
  const rot = stadiumRotation(d.site.orientationDeg);
  const extentW = mode === 'district' ? d.district.widthFt : ev.layout.footprintHalfLength * 2.1;
  const extentH = mode === 'district' ? d.district.lengthFt : ev.layout.footprintHalfLength * 2.1;
  const scale = size / Math.max(extentW, extentH);
  const W = size;
  const H = size;
  const toPx = (x: number, y: number): [number, number] => [W / 2 + x * scale, H / 2 - y * scale];

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = W * dpr;
    c.height = H * dpr;
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = mode === 'district' ? '#9a9890' : '#203040';
    g.fillRect(0, 0, W, H);

    if (mode === 'district') {
      const dist = d.district;
      if (dist.water !== 'none') {
        g.fillStyle = '#2b6c8f';
        const half = { w: dist.widthFt / 2, l: dist.lengthFt / 2 };
        const r = {
          east: [half.w - 200, -half.l, 2000, dist.lengthFt], west: [-half.w - 1800, -half.l, 2000, dist.lengthFt],
          north: [-half.w, half.l - 200, dist.widthFt, 2000], south: [-half.w, -half.l - 1800, dist.widthFt, 2000],
        }[dist.water]!;
        const [x0, y0] = toPx(r[0], r[1] + r[3]);
        g.fillRect(x0, y0, r[2] * scale, r[3] * scale);
      }
      g.fillStyle = '#3d4148';
      for (const s of districtStreets(dist, d.site.lotWidthFt, d.site.lotLengthFt)) {
        const [x0, y0] = toPx(s.x - s.w / 2, s.y + s.h / 2);
        g.fillRect(x0, y0, s.w * scale, s.h * scale);
      }
      const [lx, ly] = toPx(-d.site.lotWidthFt / 2, d.site.lotLengthFt / 2);
      g.fillStyle = '#cbbda3';
      g.fillRect(lx, ly, d.site.lotWidthFt * scale, d.site.lotLengthFt * scale);
      for (const p of dist.parcels) {
        const [x0, y0] = toPx(p.x - p.w / 2, p.y + p.h / 2);
        g.fillStyle = USES[p.use].color;
        g.fillRect(x0 + 1, y0 + 1, p.w * scale - 2, p.h * scale - 2);
        if (p.heritage) {
          g.fillStyle = '#fff';
          g.font = '10px sans-serif';
          g.fillText('★', x0 + 4, y0 + 12);
        }
        if (p.id === selectedParcel) {
          g.strokeStyle = '#ffd43b';
          g.lineWidth = 3;
          g.strokeRect(x0 + 1, y0 + 1, p.w * scale - 2, p.h * scale - 2);
        }
      }
    }

    // Stadium: heatmap cells, outermost tier last.
    const f = ev.layout.front;
    for (const t of ev.layout.tiers) {
      t.segments.forEach((seg, si) => {
        for (const r of t.rows) {
          if (r.index % 2 && mode === 'district') continue;
          const id = cellId(ev, t.index, si, r.index);
          const score = id >= 0 ? ev.seats[id].score : 50;
          const off0 = r.frontOffset;
          const off1 = r.frontOffset + t.tread * (mode === 'district' ? 2 : 1);
          const pts = [pointAt(f, seg.piece, seg.t0, off0), pointAt(f, seg.piece, seg.t1, off0), pointAt(f, seg.piece, seg.t1, off1), pointAt(f, seg.piece, seg.t0, off1)];
          g.beginPath();
          pts.forEach((p, i) => {
            const w = localToWorld(p.x, p.y, rot);
            const [px, py] = toPx(w.x, w.y);
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          });
          g.closePath();
          g.fillStyle = scoreCss(score);
          g.fill();
        }
      });
    }
    // Field.
    const a = ev.sport.playHalfLength;
    const b = ev.sport.playHalfWidth;
    g.beginPath();
    [[-a, -b], [a, -b], [a, b], [-a, b]].forEach(([x, y], i) => {
      const w = localToWorld(x, y, rot);
      const [px, py] = toPx(w.x, w.y);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.closePath();
    g.fillStyle = '#3a7d39';
    g.fill();

    if (player) {
      const [px, py] = toPx(player.x, player.y);
      g.save();
      g.translate(px, py);
      g.rotate(-player.yaw);
      g.fillStyle = '#ffd43b';
      g.strokeStyle = '#000';
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(6, 7);
      g.lineTo(-6, 7);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
    }
    // North arrow.
    g.fillStyle = '#fff';
    g.font = 'bold 11px sans-serif';
    g.fillText('N ↑', W - 30, 16);
  });

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onPickParcel || mode !== 'district') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left - W / 2) / scale;
    const y = -(e.clientY - rect.top - H / 2) / scale;
    const p = d.district.parcels.find((q) => Math.abs(q.x - x) < q.w / 2 && Math.abs(q.y - y) < q.h / 2);
    if (p) onPickParcel(p.id);
  };

  return <canvas ref={ref} className="planmap" style={{ width: W, height: H }} onClick={onClick} aria-label={mode === 'district' ? 'District map' : 'Sightline heatmap plan'} />;
}

const idCache = new WeakMap<Evaluation, Map<string, number>>();
function cellId(ev: Evaluation, tier: number, seg: number, row: number): number {
  let m = idCache.get(ev);
  if (!m) {
    m = new Map();
    for (const c of ev.layout.cells) m.set(`${c.tier}:${c.seg}:${c.row}`, c.id);
    idCache.set(ev, m);
  }
  return m.get(`${tier}:${seg}:${row}`) ?? -1;
}
