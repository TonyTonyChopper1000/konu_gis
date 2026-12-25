import type { PropertyType } from './types';
/** Pictures rendered from our own 3D scene (scripts/render-stills.mjs). None is a photo of a real home. */
export const STILLS: Record<'tower' | 'villa' | 'plot' | 'farm' | 'office', string[]> = {
  tower: ['tower-1', 'tower-2', 'tower-3', 'tower-4', 'tower-5', 'tower-6'],
  villa: ['villa-1', 'villa-2', 'villa-3', 'villa-4', 'villa-5', 'villa-6', 'villa-7', 'villa-8'],
  plot: ['plot-1', 'plot-2', 'plot-3', 'plot-4'],
  farm: ['farm-1', 'farm-2', 'farm-3', 'farm-4'],
  office: ['office-1', 'office-2', 'office-3'],
};
export const STILL_VIEW: Record<string, string> = {
  'tower-1': 'Street view', 'tower-2': 'Aerial', 'tower-3': 'Evening', 'tower-4': 'Street view', 'tower-5': 'Aerial', 'tower-6': 'Evening',
  'villa-1': 'Front', 'villa-2': 'Garden and pool', 'villa-3': 'Evening', 'villa-4': 'Aerial', 'villa-5': 'Front', 'villa-6': 'Garden and pool', 'villa-7': 'Evening', 'villa-8': 'Aerial',
  'plot-1': 'Aerial', 'plot-2': 'Road level', 'plot-3': 'Evening', 'plot-4': 'Aerial',
  'farm-1': 'Aerial', 'farm-2': 'Ground level', 'farm-3': 'Evening', 'farm-4': 'Aerial',
  'office-1': 'Street view', 'office-2': 'Aerial', 'office-3': 'Evening',
};
export const stillGroup = (t: PropertyType) => ({ flat: 'tower', villa: 'villa', house: 'villa', plot: 'plot', farmland: 'farm', commercial: 'office' } as const)[t];
export const stillUrl = (id: string) => `/renders/${id}.webp`;
