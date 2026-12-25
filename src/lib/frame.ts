import { boundsOf, decodeRing } from './geo';
import { boundsForView } from './map/pins';
import { searchToQuery, type SearchState } from './search-params';
import type { Area } from './types';

/** The map area that a search covers. Shared by the server's first render and the browser. */
export interface Frame { bounds: [number, number, number, number]; zoom: number }
export const FIRST = { lng: 78.38, lat: 17.42, zoom: 11.5 };
/** The view a link describes: its own map position, else its boundary, else the west of the city. */
export function startView(s: SearchState, areas: Area[]) {
  if (s.view) return s.view; const ring = s.draw ? decodeRing(s.draw) : areas.find((a) => a.id === s.area)?.ring; if (!ring) return FIRST;
  const [w, so, e, n] = boundsOf(ring); return { lng: (w + e) / 2, lat: (so + n) / 2, zoom: Math.max(8.5, Math.min(15, Math.log2(360 / Math.max(e - w, (n - so) * 1.1)) + 0.4)) };
}
export const startFrame = (s: SearchState, areas: Area[]): Frame => { const v = startView(s, areas); return { bounds: boundsForView(v, 820, 760), zoom: v.zoom }; };
export function apiQuery(s: SearchState, f: Frame, page = 0) {
  const q = new URLSearchParams(searchToQuery({ ...s, view: null, layout: 'split' })); q.set('bounds', f.bounds.map((n) => n.toFixed(5)).join()); q.set('zoom', f.zoom.toFixed(2)); if (page) q.set('page', String(page)); return q.toString();
}
