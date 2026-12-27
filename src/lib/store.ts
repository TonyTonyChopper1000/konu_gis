import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LandUnit } from './format-inr';

/** Short-lived interface state only. Search state lives in the URL; server data lives in TanStack Query. */
export interface Overlay { kind: 'property' | 'project'; id: string; from?: { src: string; x: number; y: number; w: number; h: number }; fly?: boolean }
interface UiState {
  hovered: string | null; selected: string | null; building: string | null; overlay: Overlay | null; host: boolean; panel: 'filters' | 'ask' | 'saved' | null;
  set(p: Partial<Omit<UiState, 'set'>>): void;
}
export const useUi = create<UiState>()((set) => ({ hovered: null, selected: null, building: null, overlay: null, host: false, panel: null, set: (p) => set(p) }));

export interface SavedSearch { id: string; name: string; query: string; bounds: string; zoom: number; alerts: boolean; seenAt: string }
export interface SavedProject { id: string; name: string; place: string }
export type Theme = 'light' | 'dark' | 'system';
interface Kept {
  saved: string[]; visited: string[]; compare: string[]; searches: SavedSearch[]; unit: LandUnit; theme: Theme;
  projects: SavedProject[]; looks: { id: string; name: string; query: string }[]; toggleProject(p: SavedProject): void; addLook(name: string, query: string): void; removeLook(id: string): void;
  toggleSaved(id: string): void; visit(id: string): void; toggleCompare(id: string): void; clearCompare(): void;
  addSearch(s: SavedSearch): void; editSearch(id: string, p: Partial<SavedSearch>): void; removeSearch(id: string): void;
  setUnit(u: LandUnit): void; setTheme(t: Theme): void;
}
export const COMPARE_MAX = 4;
/** Kept in this browser. There are no accounts yet. */
export const useKept = create<Kept>()(persist((set) => ({
  saved: [], visited: [], compare: [], searches: [], unit: 'sqyd', theme: 'system', projects: [], looks: [],
  toggleProject: ({ id, name, place }) => set((s) => ({ projects: s.projects.some((x) => x.id === id) ? s.projects.filter((x) => x.id !== id) : [{ id, name, place }, ...s.projects].slice(0, 200) })),
  addLook: (name, query) => set((s) => ({ looks: [{ id: crypto.randomUUID(), name, query }, ...s.looks.filter((x) => x.query !== query)].slice(0, 30) })),
  removeLook: (id) => set((s) => ({ looks: s.looks.filter((x) => x.id !== id) })),
  toggleSaved: (id) => set((s) => ({ saved: s.saved.includes(id) ? s.saved.filter((x) => x !== id) : [...s.saved, id] })),
  visit: (id) => set((s) => (s.visited.includes(id) ? s : { visited: [...s.visited.slice(-300), id] })),
  toggleCompare: (id) => set((s) => ({ compare: s.compare.includes(id) ? s.compare.filter((x) => x !== id) : s.compare.length < COMPARE_MAX ? [...s.compare, id] : s.compare })),
  clearCompare: () => set({ compare: [] }),
  addSearch: (x) => set((s) => ({ searches: [x, ...s.searches].slice(0, 30) })),
  editSearch: (id, p) => set((s) => ({ searches: s.searches.map((x) => (x.id === id ? { ...x, ...p } : x)) })),
  removeSearch: (id) => set((s) => ({ searches: s.searches.filter((x) => x.id !== id) })),
  setUnit: (unit) => set({ unit }), setTheme: (theme) => set({ theme }),
}), { name: 'konu', skipHydration: true }));
