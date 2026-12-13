import { clamp100 } from '../curves';

export interface Component {
  key: string;
  label: string;
  /** 0-100 */
  score: number;
  /** Weight inside the pillar; weights of a pillar sum to 1. */
  weight: number;
  /** Short, human explanation with the raw number behind the score. */
  detail: string;
}

export interface PillarResult {
  score: number;
  components: Component[];
}

/** Combine components into a pillar score, after adding tech bonuses keyed '<pillar>.<component>'. */
export function combine(components: Component[], bonus?: { pillar: string; map?: Record<string, number> }): PillarResult {
  if (bonus?.map) {
    for (const c of components) {
      const b = bonus.map[`${bonus.pillar}.${c.key}`];
      if (b) {
        c.score = clamp100(c.score + b);
        c.detail += ` · tech ${b > 0 ? '+' : ''}${b}`;
      }
    }
  }
  const w = components.reduce((s, c) => s + c.weight, 0);
  const score = w > 0 ? components.reduce((s, c) => s + c.score * c.weight, 0) / w : 0;
  return { score: clamp100(score), components };
}

export const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export const fmt1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
