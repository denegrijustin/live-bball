import { create } from 'zustand';
import { deltaBetween, evaluate, overallFor, type Evaluation, type ScoreDelta } from '../engine/evaluate';
import { existingDesign } from '../engine/existing';
import { normalizeDesign } from '../engine/normalize';
import { newSeed } from '../engine/rng';
import { eraForReputation, reputationFor, type Profile } from '../engine/tech';
import { applyTemplate, newDesign, type NewDesignOptions, type TemplateId } from '../engine/templates';
import type { Philosophy, StadiumDesign } from '../engine/types';
import {
  loadCurrent, loadProfile, loadSettings, loadSnapshots, saveCurrent, saveProfile, saveSettings, saveSnapshots,
  type Snapshot,
} from './persistence';

export type TabId = 'site' | 'district' | 'bowl' | 'roof' | 'concourses' | 'premium' | 'amenities' | 'tech' | 'exterior';
export type ViewMode = 'orbit' | 'sit' | 'explore';
export type Recipe = (d: StadiumDesign) => void;

const HISTORY_LIMIT = 120;
const COALESCE_MS = 700;

/** Small cache so hovering the same button twice doesn't re-run the whole evaluation. */
const evalCache = new Map<string, Evaluation>();
function cachedEvaluate(d: StadiumDesign): Evaluation {
  const key = JSON.stringify(d);
  const hit = evalCache.get(key);
  if (hit) return hit;
  const ev = evaluate(d);
  evalCache.set(key, ev);
  if (evalCache.size > 40) evalCache.delete(evalCache.keys().next().value as string);
  return ev;
}

export function applyRecipe(d: StadiumDesign, recipe: Recipe): StadiumDesign {
  const c = structuredClone(d);
  recipe(c);
  return normalizeDesign(c);
}

const same = (a: StadiumDesign, b: StadiumDesign) => JSON.stringify(a) === JSON.stringify(b);

export interface LastChange { label: string; delta: ScoreDelta; at: number }

interface State {
  started: boolean;
  design: StadiumDesign;
  ev: Evaluation;
  past: StadiumDesign[];
  future: StadiumDesign[];
  lastLabel: string;
  lastAt: number;
  philosophy: Philosophy;
  preview: { label: string; delta: ScoreDelta } | null;
  lastChange: LastChange | null;
  tab: TabId;
  view: ViewMode;
  heatmap: boolean;
  selectedCell: number | null;
  selectedParcel: string | null;
  snapshots: Snapshot[];
  compareId: string | null;
  profile: Profile;
  tipIndex: number;
  drone: boolean;
  insideStadium: boolean;
  toast: string | null;

  update: (label: string, recipe: Recipe) => void;
  canApply: (recipe: Recipe) => boolean;
  setPreview: (label: string | null, recipe?: Recipe) => void;
  undo: () => void;
  redo: () => void;
  newGame: (o: Omit<NewDesignOptions, 'seed'> & { seed?: number }) => void;
  startExisting: (id: string, mode: StadiumDesign['mode']) => void;
  loadDesign: (d: StadiumDesign) => void;
  useTemplate: (t: TemplateId) => void;
  setPhilosophy: (p: Philosophy) => void;
  setTab: (t: TabId) => void;
  setView: (v: ViewMode) => void;
  toggleHeatmap: () => void;
  selectCell: (id: number | null) => void;
  selectParcel: (id: string | null) => void;
  saveSnapshot: (name?: string) => void;
  deleteSnapshot: (id: string) => void;
  setCompare: (id: string | null) => void;
  nextTip: () => void;
  submitToClient: () => { rep: number; overall: number; newEra: boolean };
  setDrone: (on: boolean) => void;
  setInside: (on: boolean) => void;
  showToast: (msg: string | null) => void;
  setStarted: (on: boolean) => void;
}

const initialDesign = loadCurrent();
const startDesign = initialDesign ?? newDesign({ sport: 'nfl', level: 'mid', mode: 'quick', template: 'classic', seed: newSeed() });
const settings = loadSettings();

export const useStore = create<State>((set, get) => ({
  started: initialDesign !== null,
  design: startDesign,
  ev: cachedEvaluate(startDesign),
  past: [],
  future: [],
  lastLabel: '',
  lastAt: 0,
  philosophy: (settings.philosophy as Philosophy) ?? 'balanced',
  preview: null,
  lastChange: null,
  tab: 'bowl',
  view: 'orbit',
  heatmap: true,
  selectedCell: null,
  selectedParcel: null,
  snapshots: loadSnapshots(),
  compareId: null,
  profile: loadProfile(),
  tipIndex: 0,
  drone: false,
  insideStadium: false,
  toast: null,

  update: (label, recipe) => {
    const { design, past, lastLabel, lastAt, ev, philosophy } = get();
    const next = applyRecipe(design, recipe);
    if (same(next, design)) return;
    const now = Date.now();
    const coalesce = label === lastLabel && now - lastAt < COALESCE_MS && past.length > 0;
    const nextEv = cachedEvaluate(next);
    const prevLast = get().lastChange;
    const base = coalesce && prevLast ? prevLast.delta : null;
    const delta = deltaBetween(ev, nextEv, philosophy);
    const merged = base ? sumDelta(base, delta) : delta;
    set({
      design: next,
      ev: nextEv,
      past: coalesce ? past : [...past.slice(-HISTORY_LIMIT + 1), design],
      future: [],
      lastLabel: label,
      lastAt: now,
      preview: null,
      lastChange: { label, delta: merged, at: now },
      tipIndex: 0,
      selectedCell: get().view === 'sit' ? get().selectedCell : null,
    });
  },

  canApply: (recipe) => !same(applyRecipe(get().design, recipe), get().design),

  setPreview: (label, recipe) => {
    if (!label || !recipe) {
      if (get().preview) set({ preview: null });
      return;
    }
    const { design, ev, philosophy } = get();
    const next = applyRecipe(design, recipe);
    if (same(next, design)) {
      set({ preview: null });
      return;
    }
    set({ preview: { label, delta: deltaBetween(ev, cachedEvaluate(next), philosophy) } });
  },

  undo: () => {
    const { past, design, future } = get();
    const prev = past[past.length - 1];
    if (!prev) return;
    set({ design: prev, ev: cachedEvaluate(prev), past: past.slice(0, -1), future: [design, ...future], lastLabel: '', selectedCell: null });
  },
  redo: () => {
    const { past, design, future } = get();
    const next = future[0];
    if (!next) return;
    set({ design: next, ev: cachedEvaluate(next), past: [...past, design], future: future.slice(1), lastLabel: '', selectedCell: null });
  },

  newGame: (o) => {
    const era = o.mode === 'sandbox' ? (o.era ?? 2026) : Math.min(o.era ?? 2026, get().profile.era) as NewDesignOptions['era'];
    const d = newDesign({ ...o, era, seed: o.seed ?? newSeed() });
    set({ design: d, ev: cachedEvaluate(d), past: [], future: [], started: true, view: 'orbit', selectedCell: null, selectedParcel: null, lastChange: null, tab: 'bowl', insideStadium: false });
  },
  startExisting: (id, mode) => {
    const d = existingDesign(id, newSeed(), mode);
    set({ design: d, ev: cachedEvaluate(d), past: [], future: [], started: true, view: 'orbit', selectedCell: null, selectedParcel: null, lastChange: null, tab: 'bowl', insideStadium: false });
  },
  loadDesign: (d) => {
    const n = normalizeDesign(d);
    set({ design: n, ev: cachedEvaluate(n), past: [...get().past, get().design], future: [], started: true, selectedCell: null, view: 'orbit' });
  },
  useTemplate: (t) => get().update(`template:${t}`, (d) => { Object.assign(d, applyTemplate(d, t)); }),
  setPhilosophy: (p) => {
    set({ philosophy: p });
    saveSettings({ ...loadSettings(), philosophy: p });
  },
  setTab: (t) => set({ tab: t }),
  setView: (v) => set({ view: v, ...(v !== 'sit' ? {} : {}), ...(v === 'explore' ? { selectedCell: null } : {}) }),
  toggleHeatmap: () => set({ heatmap: !get().heatmap }),
  selectCell: (id) => set({ selectedCell: id }),
  selectParcel: (id) => set({ selectedParcel: id }),

  saveSnapshot: (name) => {
    const { design, ev, philosophy, snapshots } = get();
    const snap: Snapshot = {
      id: `s${Date.now().toString(36)}`,
      name: name || `Version ${snapshots.length + 1}`,
      createdAt: Date.now(),
      design: structuredClone(design),
      overall: overallFor(ev, philosophy).score,
    };
    const list = [snap, ...snapshots].slice(0, 30);
    set({ snapshots: list, toast: `Saved snapshot “${snap.name}”` });
    saveSnapshots(list);
  },
  deleteSnapshot: (id) => {
    const list = get().snapshots.filter((s) => s.id !== id);
    set({ snapshots: list, compareId: get().compareId === id ? null : get().compareId });
    saveSnapshots(list);
  },
  setCompare: (id) => set({ compareId: id }),
  nextTip: () => set({ tipIndex: get().tipIndex + 1 }),

  submitToClient: () => {
    const { ev, philosophy, profile, design } = get();
    const o = overallFor(ev, philosophy);
    const onBudget = design.budget === null || ev.cost.total <= design.budget;
    const rep = design.mode === 'sandbox' ? 0 : reputationFor(o.score, onBudget);
    const reputation = profile.reputation + rep;
    const era = eraForReputation(reputation);
    const next: Profile = {
      reputation, commissions: profile.commissions + (design.mode === 'sandbox' ? 0 : 1),
      bestOverall: Math.max(profile.bestOverall, o.score), era: Math.max(profile.era, era) as Profile['era'],
    };
    set({ profile: next });
    saveProfile(next);
    return { rep, overall: o.score, newEra: next.era > profile.era };
  },
  setDrone: (on) => set({ drone: on }),
  setInside: (on) => set({ insideStadium: on }),
  showToast: (msg) => set({ toast: msg }),
  setStarted: (on) => set({ started: on }),
}));

function sumDelta(a: ScoreDelta, b: ScoreDelta): ScoreDelta {
  return {
    design: a.design + b.design, comfort: a.comfort + b.comfort, sightlines: a.sightlines + b.sightlines,
    entertainment: a.entertainment + b.entertainment, overall: a.overall + b.overall, cost: a.cost + b.cost,
    capacity: a.capacity + b.capacity,
  };
}

// Autosave the working design.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useStore.subscribe((s, prev) => {
  if (s.design !== prev.design && s.started) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveCurrent(s.design), 400);
  }
});
