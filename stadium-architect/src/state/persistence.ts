import { parseDesignJson } from '../engine/share';
import { NEW_PROFILE, type Profile } from '../engine/tech';
import type { StadiumDesign } from '../engine/types';

const KEY_CURRENT = 'sa.current.v1';
const KEY_SNAPSHOTS = 'sa.snapshots.v1';
const KEY_PROFILE = 'sa.profile.v1';
const KEY_SETTINGS = 'sa.settings.v1';

export interface Snapshot {
  id: string;
  name: string;
  createdAt: number;
  design: StadiumDesign;
  overall: number;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the game still works, it just won't persist.
  }
}

export function loadCurrent(): StadiumDesign | null {
  try {
    const raw = localStorage.getItem(KEY_CURRENT);
    return raw ? parseDesignJson(raw) : null;
  } catch {
    return null;
  }
}
export const saveCurrent = (d: StadiumDesign) => write(KEY_CURRENT, d);

export function loadSnapshots(): Snapshot[] {
  const list = read<Snapshot[]>(KEY_SNAPSHOTS, []);
  return list.flatMap((s) => {
    try {
      return [{ ...s, design: parseDesignJson(JSON.stringify(s.design)) }];
    } catch {
      return [];
    }
  });
}
export const saveSnapshots = (s: Snapshot[]) => write(KEY_SNAPSHOTS, s);

export const loadProfile = (): Profile => ({ ...NEW_PROFILE, ...read<Partial<Profile>>(KEY_PROFILE, {}) });
export const saveProfile = (p: Profile) => write(KEY_PROFILE, p);

export interface Settings { philosophy: string; muted: boolean; reducedMotion: boolean }
export const loadSettings = (): Partial<Settings> => read<Partial<Settings>>(KEY_SETTINGS, {});
export const saveSettings = (s: Partial<Settings>) => write(KEY_SETTINGS, s);

export function downloadJson(d: StadiumDesign) {
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${d.name.replace(/[^\w-]+/g, '_')}.stadium.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
