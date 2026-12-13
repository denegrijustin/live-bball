import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, InstancedMesh, MeshStandardMaterial, Object3D, Path, RepeatWrapping,
  Shape, ShapeGeometry, type BufferGeometry, type Material, type MeshStandardMaterialParameters,
} from 'three';
import { useStore } from '../state/store';
import { districtStreets, USES, type District as DistrictT, type Parcel } from '../engine/district';
import { mulberry32 } from '../engine/rng';
import { districtObstacles, localToWorld, resolveWalk, stadiumGates, stadiumRotation } from '../engine/world';
import { frontOutline } from './bowlGeometry';
import { paverTexture, parkingTexture, windowTexture } from './textures';

export interface Inst { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry?: number; color?: string }

/** Draws many copies of one geometry. Positions are three.js coordinates. */
export function Instanced({ items, geometry, material, castShadow }: { items: Inst[]; geometry: BufferGeometry; material: Material; castShadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.scale.set(it.sx, it.sy, it.sz);
      o.rotation.set(0, it.ry ?? 0, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.color) m.setColorAt(i, c.set(it.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items]);
  if (items.length === 0) return null;
  return <instancedMesh key={items.length} ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} receiveShadow />;
}

const unitBox = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const treeTop = new ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0);
const tent = new ConeGeometry(0.7, 1, 4).translate(0, 0.5, 0);
const person = new CylinderGeometry(0.35, 0.45, 1, 6).translate(0, 0.5, 0);

export function DistrictWorld() {
  const d = useStore((s) => s.ev.design);
  const layout = useStore((s) => s.ev.layout);
  const selectParcel = useStore((s) => s.selectParcel);
  const selectedParcel = useStore((s) => s.selectedParcel);
  const tab = useStore((s) => s.tab);
  const view = useStore((s) => s.view);
  const district = d.district;
  const rot = stadiumRotation(d.site.orientationDeg);

  const streets = useMemo(() => districtStreets(district, d.site.lotWidthFt, d.site.lotLengthFt), [district, d.site.lotWidthFt, d.site.lotLengthFt]);

  const apron = useMemo(() => {
    const s = new Shape();
    const W = d.site.lotWidthFt / 2;
    const L = d.site.lotLengthFt / 2;
    s.moveTo(-W, -L);
    s.lineTo(W, -L);
    s.lineTo(W, L);
    s.lineTo(-W, L);
    s.closePath();
    const hole = new Path();
    frontOutline(layout, layout.outerOffset - 0.5, 10).forEach((p, i) => {
      const w = localToWorld(p.x, p.y, rot);
      if (i === 0) hole.moveTo(w.x, w.y);
      else hole.lineTo(w.x, w.y);
    });
    hole.closePath();
    s.holes.push(hole);
    return new ShapeGeometry(s);
  }, [layout, rot, d.site.lotWidthFt, d.site.lotLengthFt]);

  const content = useMemo(() => parcelContents(district), [district]);
  const skyline = useMemo(() => surroundings(district, d.site.type, d.site.seed), [district, d.site.type, d.site.seed]);
  const mats = useMemo(() => {
    const win = windowTexture();
    return {
      box: makeMat('#ffffff', { map: win }),
      plain: makeMat('#ffffff'),
      tree: makeMat('#2f6b3a'),
      tent: makeMat('#ffffff'),
    };
  }, []);

  const pickParcel = (e: ThreeEvent<MouseEvent>, p: Parcel) => {
    if (view === 'explore' || e.delta > 6) return;
    e.stopPropagation();
    selectParcel(p.id);
    useStore.getState().setTab('district');
  };

  return (
    <group>
      {/* Wider land and the district base. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]} receiveShadow>
        <planeGeometry args={[14000, 14000]} />
        <meshStandardMaterial color={d.site.type === 'urban' ? '#7d8077' : '#6f8f55'} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]} receiveShadow>
        <planeGeometry args={[district.widthFt, district.lengthFt]} />
        <meshStandardMaterial color="#9a9890" roughness={1} />
      </mesh>
      {district.water !== 'none' && <Water district={district} />}
      {district.rail !== 'none' && <Rail district={district} />}
      {/* Stadium lot plaza around the building. */}
      <mesh geometry={apron} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial map={paverTex(d.site.lotWidthFt / 16, d.site.lotLengthFt / 16)} roughness={1} />
      </mesh>
      {streets.map((s, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[s.x, -0.1 + (i % 2) * 0.01, -s.y]} receiveShadow>
          <planeGeometry args={[s.w, s.h]} />
          <meshStandardMaterial color="#3d4148" roughness={1} />
        </mesh>
      ))}
      {district.parcels.map((p) => (
        <mesh key={p.id} rotation={[-Math.PI / 2, 0, 0]} position={[p.x, 0.04, -p.y]} onClick={(e) => pickParcel(e, p)} receiveShadow>
          <planeGeometry args={[p.w, p.h]} />
          <ParcelMaterial parcel={p} />
        </mesh>
      ))}
      {selectedParcel && tab === 'district' && view !== 'explore' && <ParcelHighlight parcel={district.parcels.find((p) => p.id === selectedParcel)} />}
      <Instanced items={content.buildings} geometry={unitBox} material={mats.box} castShadow />
      <Instanced items={content.solids} geometry={unitBox} material={mats.plain} castShadow />
      <Instanced items={content.trees} geometry={treeTop} material={mats.tree} castShadow />
      <Instanced items={content.tents} geometry={tent} material={mats.tent} />
      <Instanced items={skyline} geometry={unitBox} material={mats.box} />
      <Crowd />
      <Traffic />
    </group>
  );
}

function makeMat(color: string, extra: Partial<MeshStandardMaterialParameters> = {}) {
  return new MeshStandardMaterial({ color, roughness: 0.9, ...extra });
}

function paverTex(rx: number, ry: number) {
  const t = paverTexture().clone();
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}

function ParcelMaterial({ parcel }: { parcel: Parcel }) {
  const use = parcel.use;
  const map = useMemo(() => {
    if (use === 'parking') {
      const t = parkingTexture().clone();
      t.wrapS = t.wrapT = RepeatWrapping;
      t.repeat.set(parcel.w / 64, parcel.h / 60);
      t.needsUpdate = true;
      return t;
    }
    if (use === 'plaza' || use === 'fan-zone' || use === 'mixed-use' || use === 'transit') return paverTex(parcel.w / 16, parcel.h / 16);
    return null;
  }, [use, parcel.w, parcel.h]);
  const color = use === 'tailgate' || use === 'park' || use === 'practice' ? USES[use].color : '#ffffff';
  return <meshStandardMaterial color={color} map={map} roughness={1} />;
}

function ParcelHighlight({ parcel }: { parcel?: Parcel }) {
  if (!parcel) return null;
  return (
    <mesh position={[parcel.x, 3, -parcel.y]}>
      <boxGeometry args={[parcel.w + 8, 6, parcel.h + 8]} />
      <meshBasicMaterial color="#ffd43b" transparent opacity={0.35} depthWrite={false} />
    </mesh>
  );
}

function Water({ district }: { district: DistrictT }) {
  const W = district.widthFt / 2;
  const L = district.lengthFt / 2;
  const span = 6000;
  const pos: Record<string, [number, number, number, number]> = {
    east: [W - 200 + span / 2, 0, span, L * 2 + span],
    west: [-(W - 200) - span / 2, 0, span, L * 2 + span],
    north: [0, L - 200 + span / 2, W * 2 + span, span],
    south: [0, -(L - 200) - span / 2, W * 2 + span, span],
  };
  const [x, y, w, h] = pos[district.water];
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, -0.2, -y]}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color="#2b6c8f" roughness={0.15} metalness={0.3} />
    </mesh>
  );
}

function Rail({ district }: { district: DistrictT }) {
  const W = district.widthFt / 2;
  const L = district.lengthFt / 2;
  const vertical = district.rail === 'east' || district.rail === 'west';
  const x = district.rail === 'east' ? W - 25 : district.rail === 'west' ? -W + 25 : 0;
  const y = district.rail === 'north' ? L - 25 : district.rail === 'south' ? -L + 25 : 0;
  return (
    <group position={[x, 0.3, -y]}>
      <mesh rotation={[-Math.PI / 2, 0, vertical ? Math.PI / 2 : 0]}>
        <planeGeometry args={[vertical ? district.lengthFt : district.widthFt, 30]} />
        <meshStandardMaterial color="#5a4a3c" />
      </mesh>
      {[-5, 5].map((o) => (
        <mesh key={o} position={vertical ? [o, 0.6, 0] : [0, 0.6, o]}>
          <boxGeometry args={vertical ? [0.6, 0.6, district.lengthFt] : [district.widthFt, 0.6, 0.6]} />
          <meshStandardMaterial color="#9aa0a6" metalness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

interface Contents { buildings: Inst[]; solids: Inst[]; trees: Inst[]; tents: Inst[] }

function parcelContents(district: DistrictT): Contents {
  const out: Contents = { buildings: [], solids: [], trees: [], tents: [] };
  for (const p of district.parcels) {
    const rand = mulberry32(p.seed);
    const x0 = p.x - p.w / 2;
    const y0 = p.y - p.h / 2;
    const at = (fx: number, fy: number) => ({ x: x0 + fx * p.w, z: -(y0 + fy * p.h) });
    switch (p.use) {
      case 'mixed-use': {
        // A perimeter block: 2x2 buildings of varied heights.
        for (const [fx, fy] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) {
          const h = 50 + rand() * 170;
          const c = at(fx, fy);
          out.buildings.push({ x: c.x, y: 0, z: c.z, sx: p.w * 0.4, sy: h, sz: p.h * 0.4, color: ['#d9cbb8', '#c7d3dc', '#e2c7b0', '#cfcfcf'][Math.floor(rand() * 4)] });
        }
        break;
      }
      case 'transit': {
        const c = at(0.5, 0.5);
        out.solids.push({ x: c.x, y: 0, z: c.z, sx: p.w * 0.8, sy: 34, sz: p.h * 0.35, color: '#3b82c4' });
        out.solids.push({ x: c.x, y: 34, z: c.z, sx: p.w * 0.85, sy: 4, sz: p.h * 0.45, color: '#e9ecef' });
        break;
      }
      case 'fan-zone': {
        const c = at(0.5, 0.2);
        out.solids.push({ x: c.x, y: 0, z: c.z, sx: 80, sy: 6, sz: 40, color: '#222' });
        out.solids.push({ x: c.x, y: 6, z: c.z - 15, sx: 70, sy: 30, sz: 3, color: '#d9480f' });
        for (let i = 0; i < 14; i++) {
          const t = at(0.1 + rand() * 0.8, 0.45 + rand() * 0.5);
          out.tents.push({ x: t.x, y: 0, z: t.z, sx: 14, sy: 12, sz: 14, ry: Math.PI / 4, color: i % 2 ? '#ffffff' : '#ffd43b' });
        }
        break;
      }
      case 'tailgate': {
        for (let i = 0; i < 36; i++) {
          const t = at(0.05 + rand() * 0.9, 0.05 + rand() * 0.9);
          out.tents.push({ x: t.x, y: 0, z: t.z, sx: 10, sy: 9, sz: 10, ry: Math.PI / 4, color: ['#ffffff', '#d9480f', '#1c4e80', '#ffd43b'][i % 4] });
        }
        for (let i = 0; i < 8; i++) addTree(out, at(rand(), rand()), 30 + rand() * 20);
        break;
      }
      case 'park': {
        for (let i = 0; i < 40; i++) addTree(out, at(0.05 + rand() * 0.9, 0.05 + rand() * 0.9), 25 + rand() * 30);
        break;
      }
      case 'plaza': {
        for (let i = 0; i < 12; i++) addTree(out, at(0.1 + (i % 4) * 0.27, 0.15 + Math.floor(i / 4) * 0.35), 26);
        break;
      }
      case 'practice': {
        const c = at(0.5, 0.5);
        out.solids.push({ x: c.x, y: 0.05, z: c.z, sx: p.w * 0.8, sy: 0.3, sz: p.h * 0.55, color: '#4e9a52' });
        break;
      }
      case 'parking': {
        for (let i = 0; i < 40; i++) {
          if (rand() < 0.35) continue;
          const t = at(0.04 + (i % 10) * 0.1, 0.18 + Math.floor(i / 10) * 0.22);
          out.solids.push({ x: t.x, y: 0, z: t.z, sx: 7, sy: 5, sz: 15, color: ['#c92a2a', '#e9ecef', '#343a40', '#1971c2', '#868e96'][i % 5] });
        }
        break;
      }
    }
  }
  return out;
}

function addTree(out: Contents, c: { x: number; z: number }, h: number) {
  out.trees.push({ x: c.x, y: h * 0.25, z: c.z, sx: h * 0.55, sy: h * 0.8, sz: h * 0.55 });
}

function surroundings(district: DistrictT, siteType: string, seed: number): Inst[] {
  const rand = mulberry32(seed ^ 0xb10c);
  const out: Inst[] = [];
  const W = district.widthFt / 2;
  const L = district.lengthFt / 2;
  const tall = siteType === 'urban' ? 420 : siteType === 'waterfront' ? 260 : siteType === 'campus' ? 90 : 45;
  for (let i = 0; i < 260; i++) {
    const side = Math.floor(rand() * 4);
    const depth = 120 + rand() * 1300;
    const along = (rand() * 2 - 1) * (side < 2 ? W + 1300 : L + 1300);
    let x = 0;
    let y = 0;
    if (side === 0) { x = along; y = L + depth; }
    if (side === 1) { x = along; y = -L - depth; }
    if (side === 2) { x = W + depth; y = along; }
    if (side === 3) { x = -W - depth; y = along; }
    const water = district.water;
    if ((water === 'east' && x > W - 200) || (water === 'west' && x < -W + 200) || (water === 'north' && y > L - 200) || (water === 'south' && y < -L + 200)) continue;
    const near = 1 - Math.min(1, depth / 1400);
    const h = 25 + rand() * tall * (0.35 + 0.65 * near * rand() + 0.2);
    const s = 50 + rand() * 90;
    out.push({ x, y: 0, z: -y, sx: s, sy: h, sz: s * (0.6 + rand() * 0.8), color: ['#cfc6b8', '#b9c3cc', '#d6c2ad', '#a9a9a9'][i % 4] });
  }
  return out;
}

/** Pre-game crowd: fans stream between the district and the stadium gates. Kept out of buildings and the shell. */
function Crowd() {
  const ev = useStore((s) => s.ev);
  const d = ev.design;
  const rot = stadiumRotation(d.site.orientationDeg);
  const world = useMemo(() => ({
    layout: ev.layout, rot, obstacles: districtObstacles(d.district), halfWidth: d.district.widthFt / 2, halfLength: d.district.lengthFt / 2,
  }), [ev.layout, rot, d.district]);
  const gates = useMemo(() => stadiumGates(ev.layout, rot), [ev.layout, rot]);
  const count = 420;
  const agents = useMemo(() => {
    const rand = mulberry32(d.site.seed ^ 0xc0ffee);
    const targets = [...gates.map((g) => ({ x: g.x, y: g.y })), ...d.district.parcels.filter((p) => p.use !== 'mixed-use' && p.use !== 'transit').map((p) => ({ x: p.x, y: p.y }))];
    const tx = (i: number) => targets[i % targets.length];
    return Array.from({ length: count }, (_, i) => {
      const start = tx(Math.floor(rand() * targets.length));
      return {
        x: start.x + (rand() - 0.5) * 120, y: start.y + (rand() - 0.5) * 120,
        target: tx(Math.floor(rand() * targets.length)), speed: 3.5 + rand() * 2.5, color: ['#d9480f', '#1c4e80', '#f1f3f5', '#2b2d42', '#ffd43b'][i % 5],
        pick: () => tx(Math.floor(Math.random() * targets.length)),
      };
    });
  }, [gates, d.district, d.site.seed]);
  const ref = useRef<InstancedMesh>(null);
  const o = useMemo(() => new Object3D(), []);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    agents.forEach((a, i) => m.setColorAt(i, c.set(a.color)));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [agents]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const step = Math.min(dt, 0.1);
    agents.forEach((a, i) => {
      const dx = a.target.x - a.x;
      const dy = a.target.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 25) a.target = a.pick();
      else {
        a.x += (dx / dist) * a.speed * step * 6;
        a.y += (dy / dist) * a.speed * step * 6;
        const r = resolveWalk(world, a.x, a.y, false);
        if (Math.abs(r.x - a.x) + Math.abs(r.y - a.y) > 0.01) {
          // Slide around obstacles by nudging sideways.
          a.x = r.x + (-dy / dist) * 1.5;
          a.y = r.y + (dx / dist) * 1.5;
        }
      }
      o.position.set(a.x, 0, -a.y);
      o.scale.set(1.5, 5.6, 1.5);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[person, undefined, count]}><meshStandardMaterial roughness={0.8} /></instancedMesh>;
}

/** Cars circling the ring road. */
function Traffic() {
  const d = useStore((s) => s.ev.design);
  const W = d.site.lotWidthFt / 2 + 40;
  const L = d.site.lotLengthFt / 2 + 40;
  const per = 4 * (W + L);
  const count = 46;
  const ref = useRef<InstancedMesh>(null);
  const o = useMemo(() => new Object3D(), []);
  const cars = useMemo(() => Array.from({ length: count }, (_, i) => ({ s: (i / count) * per, lane: i % 2 ? 1 : -1, speed: 40 + (i % 5) * 6 })), [per]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    cars.forEach((_, i) => m.setColorAt(i, c.set(['#c92a2a', '#e9ecef', '#343a40', '#1971c2', '#f08c00'][i % 5])));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [cars]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    cars.forEach((c, i) => {
      c.s = (c.s + c.lane * c.speed * Math.min(dt, 0.1) + per) % per;
      const off = c.lane * 14;
      let x: number;
      let y: number;
      let heading: number;
      const s = c.s;
      if (s < 2 * W) { x = -W + s; y = L + off; heading = 0; }
      else if (s < 2 * W + 2 * L) { x = W + off; y = L - (s - 2 * W); heading = Math.PI / 2; }
      else if (s < 4 * W + 2 * L) { x = W - (s - 2 * W - 2 * L); y = -L - off; heading = Math.PI; }
      else { x = -W - off; y = -L + (s - 4 * W - 2 * L); heading = -Math.PI / 2; }
      o.position.set(x, 0, -y);
      o.rotation.set(0, -heading + Math.PI / 2, 0);
      o.scale.set(7, 5, 15);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[unitBox, undefined, count]} castShadow><meshStandardMaterial roughness={0.4} metalness={0.3} /></instancedMesh>;
}
