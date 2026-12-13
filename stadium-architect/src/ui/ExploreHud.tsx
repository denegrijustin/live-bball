import { useEffect, useRef, useState } from 'react';
import { useStore } from '../state/store';
import { input } from '../three/input';
import { PlanMap } from './PlanMap';

/** On-screen controls for exploring: joystick (touch), run, drone, enter/leave, and a live minimap. */
export function ExploreHud() {
  const drone = useStore((s) => s.drone);
  const setDrone = useStore((s) => s.setDrone);
  const inside = useStore((s) => s.insideStadium);
  const setInside = useStore((s) => s.setInside);
  const setView = useStore((s) => s.setView);
  const toast = useStore((s) => s.toast);
  const [pose, setPose] = useState({ ...input.pose });
  const [run, setRun] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setPose({ ...input.pose }), 200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { input.run = run; }, [run]);
  useEffect(() => () => { input.run = false; input.stick.x = 0; input.stick.y = 0; input.lift = 0; }, []);

  return (
    <div className="explore-hud">
      <div className="hud-top">
        <span className="hud-title">{drone ? '🛸 Drone' : inside ? '🏟️ On the field' : '🚶 Street level'}</span>
        <span className="hint">WASD / arrows to move · drag to look · Shift to run · E to enter or leave{drone ? ' · R / F to climb and descend' : ''}</span>
      </div>
      <div className="minimap"><PlanMap mode="district" size={180} player={inside ? null : pose} /></div>
      {toast && <div className="hud-toast">{toast}</div>}
      <Joystick />
      <div className="hud-buttons">
        <button className={`btn ${run ? 'primary' : ''}`} onClick={() => setRun(!run)}>🏃 Run</button>
        {!inside && <button className={`btn ${drone ? 'primary' : ''}`} onClick={() => setDrone(!drone)}>🛸 Drone</button>}
        {drone && (
          <>
            <HoldButton label="▲ Up" onHold={(on) => { input.lift = on ? 1 : 0; }} />
            <HoldButton label="▼ Down" onHold={(on) => { input.lift = on ? -1 : 0; }} />
          </>
        )}
        {!drone && <button className="btn" onClick={() => { input.interact = true; }}>{inside ? '🚪 Leave stadium' : '🚪 Enter'}</button>}
        {inside && <span className="hint">Click any seat to sit in it.</span>}
        <button className="btn" onClick={() => { setInside(false); setDrone(false); setView('orbit'); }}>✕ Exit explore</button>
      </div>
    </div>
  );
}

function HoldButton({ label, onHold }: { label: string; onHold: (on: boolean) => void }) {
  return (
    <button className="btn" onPointerDown={() => onHold(true)} onPointerUp={() => onHold(false)} onPointerLeave={() => onHold(false)}>{label}</button>
  );
}

/** Virtual joystick for touch screens (also works with a mouse). */
function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const R = 46;
  const onMove = (e: React.PointerEvent) => {
    if (!(e.buttons & 1) && e.pointerType === 'mouse') return;
    const r = base.current!.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2);
    let y = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(x, y);
    if (len > R) { x = (x / len) * R; y = (y / len) * R; }
    setKnob({ x, y });
    input.stick.x = x / R;
    input.stick.y = -y / R;
  };
  const end = () => { setKnob({ x: 0, y: 0 }); input.stick.x = 0; input.stick.y = 0; };
  return (
    <div ref={base} className="joystick" aria-label="Move joystick"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onMove(e); }}
      onPointerMove={onMove} onPointerUp={end} onPointerCancel={end}>
      <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
