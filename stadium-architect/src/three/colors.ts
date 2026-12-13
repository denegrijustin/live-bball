import { Color } from 'three';

/** Heatmap ramp: red (poor) -> amber -> yellow -> lime -> green (great). */
const STOPS: [number, Color][] = [
  [0, new Color('#a50f15')],
  [40, new Color('#e3542c')],
  [58, new Color('#f6b93b')],
  [72, new Color('#c5e063')],
  [86, new Color('#3fae55')],
  [100, new Color('#13773a')],
];

export function scoreColor(score: number, out = new Color()): Color {
  if (score <= STOPS[0][0]) return out.copy(STOPS[0][1]);
  for (let i = 1; i < STOPS.length; i++) {
    const [s1, c1] = STOPS[i];
    if (score <= s1) {
      const [s0, c0] = STOPS[i - 1];
      return out.copy(c0).lerp(c1, (score - s0) / (s1 - s0));
    }
  }
  return out.copy(STOPS[STOPS.length - 1][1]);
}

export function scoreCss(score: number): string {
  return `#${scoreColor(score).getHexString()}`;
}

export const FACADE_COLORS = {
  brick: '#9c4a32',
  glass: '#7fb2d4',
  steel: '#a9b3bd',
  timber: '#b07a46',
  stone: '#cdbf9f',
} as const;

export const CONCRETE = '#b9b6ae';
export const CONCRETE_DARK = '#8f8c85';
