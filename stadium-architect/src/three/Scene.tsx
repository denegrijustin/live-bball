import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Sky } from '@react-three/drei';
import { PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useStore } from '../state/store';
import { districtObstacles, localToWorld, nearestGate, resolveWalk, stadiumGates, stadiumRotation } from '../engine/world';
import { DistrictWorld } from './District';
import { Stadium } from './Stadium';
import { input } from './input';

export function Scene() {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ position: [900, 650, 1100], fov: 45, near: 1, far: 20000 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => {
        const s = useStore.getState();
        if (s.view === 'orbit') s.selectParcel(null);
      }}
    >
      <color attach="background" args={['#a9c9e4']} />
      <fog attach="fog" args={['#bcd3e6', 3500, 11000]} />
      <Sky distance={15000} sunPosition={[2000, 1200, 800]} turbidity={6} rayleigh={1.2} />
      <hemisphereLight args={['#e6f0ff', '#7a7f6a', 1.0]} />
      <directionalLight
        position={[1400, 1800, 900]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-900}
        shadow-camera-right={900}
        shadow-camera-top={900}
        shadow-camera-bottom={-900}
        shadow-camera-far={5000}
        shadow-bias={-0.0004}
      />
      <Suspense fallback={null}>
        <Stadium />
        <DistrictWorld />
      </Suspense>
      <CameraRig />
    </Canvas>
  );
}

const ORBIT_HOME = new Vector3(900, 650, 1100);

/** Switches between orbit, the seated view and the walking/drone explorer. */
function CameraRig() {
  const view = useStore((s) => s.view);
  const selected = useStore((s) => s.selectedCell);
  const ev = useStore((s) => s.ev);
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const d = ev.design;
  const rot = stadiumRotation(d.site.orientationDeg);
  const baseY = d.typology === 'sunken' ? -d.sunkenDepthFt : 0;

  // Seat view: put the eye in the seat and look at the action.
  const seat = useMemo(() => {
    if (view !== 'sit' || selected === null) return null;
    const c = ev.layout.cells[selected];
    if (!c) return null;
    const w = localToWorld(c.x, c.y, rot);
    const eye = new Vector3(w.x, c.eyeY + baseY, -w.y);
    const focus = new Vector3(0, baseY + 4, 0);
    return { eye, focus };
  }, [view, selected, ev.layout, rot, baseY]);

  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const ctl = controls.current;
    if (view === 'sit' && seat && ctl) {
      cam.fov = 60;
      cam.position.copy(seat.eye);
      const dir = seat.focus.clone().sub(seat.eye).normalize();
      ctl.target.copy(seat.eye.clone().add(dir.multiplyScalar(0.5)));
      ctl.update();
    } else if (view === 'orbit' && ctl) {
      cam.fov = 45;
      if (cam.position.length() < 200 || cam.position.y < 30) cam.position.copy(ORBIT_HOME);
      ctl.target.set(0, 40, 0);
      ctl.update();
    }
    cam.updateProjectionMatrix();
  }, [view, seat, camera]);

  if (view === 'explore') return <Explorer />;
  const sit = view === 'sit' && !!seat;
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.12}
      enablePan={!sit}
      enableZoom={!sit}
      rotateSpeed={sit ? -0.35 : 0.6}
      minDistance={sit ? 0.5 : 120}
      maxDistance={sit ? 0.5 : 5000}
      maxPolarAngle={sit ? Math.PI * 0.95 : Math.PI * 0.47}
      minPolarAngle={sit ? Math.PI * 0.05 : 0}
      target={[0, 40, 0]}
    />
  );
}

/** Walk the district at street level (or fly a drone), enter through the gates and step onto the field. */
function Explorer() {
  const ev = useStore((s) => s.ev);
  const inside = useStore((s) => s.insideStadium);
  const drone = useStore((s) => s.drone);
  const { camera, gl } = useThree();
  const d = ev.design;
  const rot = stadiumRotation(d.site.orientationDeg);
  const baseY = d.typology === 'sunken' ? -d.sunkenDepthFt : 0;
  const world = useMemo(() => ({
    layout: ev.layout, rot, obstacles: districtObstacles(d.district), halfWidth: d.district.widthFt / 2, halfLength: d.district.lengthFt / 2,
  }), [ev.layout, rot, d.district]);
  const gates = useMemo(() => stadiumGates(ev.layout, rot), [ev.layout, rot]);
  const state = useRef({ x: 0, y: 0, yaw: 0, pitch: 0, alt: 220, init: false, lastGate: '' as string });

  // Spawn outside Gate A, facing the stadium; re-spawn when entering/leaving.
  useEffect(() => {
    const s = state.current;
    const g = gates[0];
    if (inside) {
      s.x = localToWorld(0, ev.layout.front.B0 - 20, rot).x;
      s.y = localToWorld(0, ev.layout.front.B0 - 20, rot).y;
      s.yaw = Math.atan2(s.x, -s.y);
    } else {
      const out = Math.hypot(g.x, g.y) || 1;
      s.x = g.x + (g.x / out) * 240;
      s.y = g.y + (g.y / out) * 240;
      s.yaw = Math.atan2(s.x, -s.y);
    }
    s.pitch = inside ? 0.1 : 0.22;
    input.interact = false;
    s.init = true;
    (camera as PerspectiveCamera).fov = 70;
    camera.updateProjectionMatrix();
  }, [inside, gates, ev.layout, rot, camera]);

  // Drag to look.
  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => { dragging = true; lx = e.clientX; ly = e.clientY; };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      input.look.x += e.clientX - lx;
      input.look.y += e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = () => { dragging = false; };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl]);

  useFrame((_, rawDt) => {
    const s = state.current;
    if (!s.init) return;
    const dt = Math.min(rawDt, 0.1);
    const k = input.keys;
    s.yaw -= input.look.x * 0.0035;
    s.pitch = Math.max(-1.2, Math.min(1.2, s.pitch - input.look.y * 0.0035));
    input.look.x = 0;
    input.look.y = 0;
    if (k.has('arrowleft')) s.yaw += 1.8 * dt;
    if (k.has('arrowright')) s.yaw -= 1.8 * dt;

    let fwd = input.stick.y + (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let strafe = input.stick.x + (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    const len = Math.hypot(fwd, strafe);
    if (len > 1) { fwd /= len; strafe /= len; }
    const run = input.run || k.has('shift');
    const speed = drone ? (run ? 260 : 130) : run ? 26 : 9; // ft/s: a jog, or a fast drone
    // Plan heading: yaw 0 looks north (+y).
    const hx = -Math.sin(s.yaw);
    const hy = Math.cos(s.yaw);
    s.x += (hx * fwd + hy * strafe) * speed * dt;
    s.y += (hy * fwd - hx * strafe) * speed * dt;
    if (drone) {
      const lift = input.lift + (k.has('r') || k.has(' ') ? 1 : 0) - (k.has('f') || k.has('c') ? 1 : 0);
      s.alt = Math.max(40, Math.min(900, s.alt + lift * 120 * dt));
      s.x = Math.max(-world.halfWidth - 800, Math.min(world.halfWidth + 800, s.x));
      s.y = Math.max(-world.halfLength - 800, Math.min(world.halfLength + 800, s.y));
    } else {
      const r = resolveWalk(world, s.x, s.y, inside);
      s.x = r.x;
      s.y = r.y;
    }

    const store = useStore.getState();
    if (!inside && !drone) {
      const g = nearestGate(gates, s.x, s.y);
      const label = g ? g.label : '';
      if (label !== s.lastGate) {
        s.lastGate = label;
        store.showToast(g ? `${g.label}: press E or tap Enter to go in` : null);
      }
      if (input.interact && g) store.setInside(true);
    } else if (inside && input.interact) {
      store.setInside(false);
    }
    input.interact = false;

    input.pose.x = s.x;
    input.pose.y = s.y;
    input.pose.yaw = s.yaw;
    const eyeY = drone ? s.alt : (inside ? baseY : 0) + 5.6;
    camera.position.set(s.x, eyeY, -s.y);
    const cp = Math.cos(s.pitch);
    const look = new Vector3(hx * cp, Math.sin(s.pitch) - (drone ? 0.5 : 0), -hy * cp);
    camera.lookAt(camera.position.clone().add(look));
  });
  return null;
}
