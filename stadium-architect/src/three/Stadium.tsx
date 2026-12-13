import { useEffect, useMemo, useRef } from 'react';
import { type ThreeEvent } from '@react-three/fiber';
import {
  CylinderGeometry, DoubleSide, InstancedMesh, MeshStandardMaterial, Object3D, Shape, ShapeGeometry,
} from 'three';
import { useStore } from '../state/store';
import { stadiumRotation } from '../engine/world';
import { pointAt } from '../engine/geometry';
import { buildBowlMesh, buildShellGeometry, frontOutline } from './bowlGeometry';
import { boardTexture, facadeTexture, fieldTexture } from './textures';

/** The stadium in its local frame, rotated to the site orientation and lowered for a sunken bowl. */
export function Stadium() {
  const ev = useStore((s) => s.ev);
  const heatmap = useStore((s) => s.heatmap);
  const view = useStore((s) => s.view);
  const selectCell = useStore((s) => s.selectCell);
  const selected = useStore((s) => s.selectedCell);
  const d = ev.design;
  const layout = ev.layout;
  const rot = stadiumRotation(d.site.orientationDeg);
  const baseY = d.typology === 'sunken' ? -d.sunkenDepthFt : 0;
  const showHeat = heatmap && view !== 'explore';

  const bowl = useMemo(
    () => buildBowlMesh(ev, showHeat ? 'heatmap' : 'seats', d.exterior.seatColor, d.exterior.accentColor),
    [ev, showHeat, d.exterior.seatColor, d.exterior.accentColor],
  );
  useEffect(() => () => bowl.geometry.dispose(), [bowl]);
  const shell = useMemo(() => buildShellGeometry(layout), [layout]);
  useEffect(() => () => { shell.facade.dispose(); shell.decks.dispose(); }, [shell]);

  const grass = useMemo(() => {
    const pts = frontOutline(layout, 0, 10);
    const s = new Shape();
    pts.forEach((p, i) => (i === 0 ? s.moveTo(p.x, p.y) : s.lineTo(p.x, p.y)));
    s.closePath();
    return new ShapeGeometry(s);
  }, [layout]);

  const facadeMat = useMemo(() => {
    const tex = facadeTexture(d.exterior.facade, d.exterior.accentColor);
    return new MeshStandardMaterial({
      map: tex, side: DoubleSide, roughness: d.exterior.facade === 'glass' ? 0.2 : 0.85,
      metalness: d.exterior.facade === 'glass' || d.exterior.facade === 'steel' ? 0.35 : 0,
      color: '#ffffff',
    });
  }, [d.exterior.facade, d.exterior.accentColor]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (view === 'explore' && !useStore.getState().insideStadium) return;
    if (e.delta > 6) return; // a drag, not a click
    e.stopPropagation();
    const tri = e.faceIndex ?? -1;
    const cell = tri >= 0 ? bowl.triCell[tri] : -1;
    if (cell >= 0) selectCell(cell);
  };

  const selCell = selected !== null ? layout.cells[selected] : null;

  return (
    <group rotation={[0, rot, 0]} position={[0, baseY, 0]}>
      <mesh geometry={bowl.geometry} onClick={onClick} castShadow receiveShadow>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.9} flatShading />
      </mesh>
      <mesh geometry={shell.facade} material={facadeMat} castShadow />
      <mesh geometry={shell.decks}>
        <meshStandardMaterial color="#9a978f" side={DoubleSide} roughness={1} />
      </mesh>
      {/* Grass inside the front-row line and the field itself. */}
      <mesh geometry={grass} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} receiveShadow>
        <meshStandardMaterial color="#3a7d39" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]} receiveShadow>
        <planeGeometry args={[ev.sport.playHalfLength * 2, ev.sport.playHalfWidth * 2]} />
        <meshStandardMaterial map={fieldTexture(d.site.teamName, d.exterior.accentColor)} roughness={1} />
      </mesh>
      <Columns />
      <Videoboards />
      <Gates />
      {selCell && <SeatMarker x={selCell.x} y={selCell.y} h={selCell.eyeY} />}
    </group>
  );
}

function Columns() {
  const layout = useStore((s) => s.ev.layout);
  const cols = useMemo(() => layout.tiers.flatMap((t) => t.columns), [layout]);
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new CylinderGeometry(1.25, 1.25, 1, 8), []);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    cols.forEach((c, i) => {
      const tier = layout.tiers.find((t) => t.columns.includes(c));
      const base = tier ? layout.tiers[tier.index - 1].rows.reduce((h, r) => (r.frontOffset <= c.offset ? r.floorY : h), 0) : 0;
      const h = Math.max(1, c.topY - base);
      o.position.set(c.x, base + h / 2, -c.y);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.count = cols.length;
    m.instanceMatrix.needsUpdate = true;
  }, [cols, layout]);
  if (cols.length === 0) return null;
  return (
    <instancedMesh key={cols.length} ref={ref} args={[geo, undefined, cols.length]} castShadow>
      <meshStandardMaterial color="#6b6f75" metalness={0.4} roughness={0.6} />
    </instancedMesh>
  );
}

function Videoboards() {
  const ev = useStore((s) => s.ev);
  const d = ev.design;
  const layout = ev.layout;
  const tex = boardTexture(d.site.teamName, d.exterior.accentColor);
  const halo = d.tech.includes('halo-board');
  const top = layout.heightFt;
  const area = d.entertainment.boards[0]?.areaSqFt ?? 6000;
  const w = Math.sqrt(area * 3.2);
  const h = w / 3.2;
  const ends = (['E', 'W'] as const).map((piece) => {
    const tier = [...layout.tiers].reverse().find((t) => t.tier.coverage[piece]);
    const off = tier ? tier.backOffset - 6 : 20;
    const p = pointAt(layout.front, piece, 0.5, off);
    const y = (tier ? tier.topY : 30) + h / 2 + 6;
    return { x: p.x, y, z: -p.y, face: piece === 'E' ? -Math.PI / 2 : Math.PI / 2 };
  });
  return (
    <group>
      {ends.map((e, i) => (
        <group key={i} position={[e.x, e.y, e.z]} rotation={[0, e.face, 0]}>
          <mesh>
            <boxGeometry args={[w + 6, h + 6, 4]} />
            <meshStandardMaterial color="#1b1f27" />
          </mesh>
          <mesh position={[0, 0, 2.1]}>
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial map={tex} toneMapped={false} />
          </mesh>
          <mesh position={[0, -e.y / 2 - h / 2, -4]}>
            <boxGeometry args={[4, e.y - h, 4]} />
            <meshStandardMaterial color="#555" />
          </mesh>
        </group>
      ))}
      {halo && (
        <group position={[0, Math.min(top + 10, 125), 0]}>
          <mesh>
            <cylinderGeometry args={[105, 105, 42, 48, 1, true]} />
            <meshBasicMaterial map={tex} side={DoubleSide} toneMapped={false} />
          </mesh>
          <mesh position={[0, 30, 0]}>
            <torusGeometry args={[105, 3, 6, 48]} />
            <meshStandardMaterial color="#222" />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Gates() {
  const ev = useStore((s) => s.ev);
  const layout = ev.layout;
  const accent = ev.design.exterior.accentColor;
  return (
    <group>
      {(['N', 'E', 'S', 'W'] as const).map((piece) => {
        const p = pointAt(layout.front, piece, 0.5, layout.outerOffset + 1);
        // Face the box's +z along the outward normal (plan (nx, ny) -> three (nx, 0, -ny)).
        const angle = Math.atan2(p.nx, -p.ny);
        return (
          <group key={piece} position={[p.x, 0, -p.y]} rotation={[0, angle, 0]}>
            <mesh position={[0, 14, 0]}>
              <boxGeometry args={[40, 28, 3]} />
              <meshStandardMaterial color="#1f2430" />
            </mesh>
            <mesh position={[0, 31, 0]}>
              <boxGeometry args={[48, 6, 4]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.3} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function SeatMarker({ x, y, h }: { x: number; y: number; h: number }) {
  return (
    <group position={[x, h + 6, -y]}>
      <mesh>
        <sphereGeometry args={[3, 12, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, -4, 0]}>
        <coneGeometry args={[2.2, 5, 10]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

