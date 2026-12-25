import type { LngLat, PointPin } from '../types';

/** One mark on the map: a single home, or a building holding several of the homes in this search. */
export interface Mark { key: string; at: LngLat; price: number; rank: number; isNew: boolean; units: PointPin[] }

export function groupByBuilding(points: PointPin[]): Mark[] {
  const by = new Map<string, Mark>();
  for (const p of points) {
    const key = p.buildingId ?? p.id, m = by.get(key);
    if (m) { m.units.push(p); m.price = Math.min(m.price, p.price); m.rank = Math.min(m.rank, p.rank); m.isNew ||= p.isNew; }
    else by.set(key, { key, at: [p.lng, p.lat], price: p.price, rank: p.rank, isNew: p.isNew, units: [p] });
  }
  return [...by.values()].map((m) => (m.units.length === 1 ? { ...m, key: m.units[0]!.id } : m)).sort((a, b) => a.rank - b.rank);
}
export const pillLimit = (zoom: number) => (zoom < 12.5 ? 45 : zoom < 14.5 ? 90 : 180);

/**
 * Best-ranked first: a mark becomes a price pill if it has room, otherwise it stays a dot.
 * `always` marks (hovered, selected) get a pill whatever is underneath.
 */
export function placePins(marks: Mark[], project: (at: LngLat) => { x: number; y: number }, size: { width: number; height: number }, zoom: number, always: ReadonlySet<string> = new Set(), taken: { x: number; y: number; w: number; h: number }[] = []) {
  const pills: Mark[] = [], dots: Mark[] = [], limit = pillLimit(zoom), cell = 80, grid = new Map<string, { x: number; y: number; w: number; h: number }[]>();
  const cells = (b: { x: number; y: number; w: number; h: number }) => { const out: string[] = []; for (let i = Math.floor(b.x / cell); i <= Math.floor((b.x + b.w) / cell); i++) for (let j = Math.floor(b.y / cell); j <= Math.floor((b.y + b.h) / cell); j++) out.push(`${i}:${j}`); return out; };
  const put = (b: { x: number; y: number; w: number; h: number }) => cells(b).forEach((k) => { const l = grid.get(k); if (l) l.push(b); else grid.set(k, [b]); });
  taken.forEach(put);
  for (const m of marks) {
    const forced = always.has(m.key) || m.units.some((u) => always.has(u.id));
    const p = project(m.at); if (p.x < -40 || p.y < -10 || p.x > size.width + 40 || p.y > size.height + 40) { if (forced) pills.push(m); else dots.push(m); continue; }
    const w = 82, b = { x: p.x - w / 2, y: p.y - 40, w, h: 36 };
    const free = pills.length < limit && !cells(b).some((k) => grid.get(k)?.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y));
    if (forced || free) { pills.push(m); put(b); } else dots.push(m);
  }
  return { pills, dots };
}
/** The map area for a view when no map is running yet (first server render, list-only layouts, map down). */
export function boundsForView(v: { lng: number; lat: number; zoom: number }, width: number, height: number): [number, number, number, number] {
  const world = 512 * 2 ** v.zoom, dx = (width / 2 / world) * 360, y = Math.asinh(Math.tan((v.lat * Math.PI) / 180)), dy = (height / 2 / world) * 2 * Math.PI, lat = (k: number) => (Math.atan(Math.sinh(k)) * 180) / Math.PI;
  return [v.lng - dx, lat(y - dy), v.lng + dx, lat(y + dy)];
}
