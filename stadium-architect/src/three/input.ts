/** Shared, mutable input state for the explore controller (keyboard, touch joystick, HUD buttons). */
export const input = {
  keys: new Set<string>(),
  /** Joystick vector: x = strafe right, y = forward (-1..1). */
  stick: { x: 0, y: 0 },
  /** Accumulated look delta in pixels from drags, consumed each frame. */
  look: { x: 0, y: 0 },
  /** Altitude change for drone mode (-1..1). */
  lift: 0,
  run: false,
  interact: false,
  /** Where the explorer is (world plan ft) and which way it faces, for the minimap. */
  pose: { x: 0, y: 0, yaw: 0 },
};

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    input.keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === 'e') input.interact = true;
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());
}
