import type { Bounds, LngLat, SiteLayout } from './types';

const M = 111_320;
/** Metres east/north of an origin, to longitude/latitude. Good to well under a metre at site scale. */
export const toLngLat = ([x, y]: LngLat, [lng, lat]: LngLat): LngLat => [lng + x / (M * Math.cos((lat * Math.PI) / 180)), lat + y / M];

export function boundsOf(points: LngLat[]): Bounds {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of points) { w = Math.min(w, x); s = Math.min(s, y); e = Math.max(e, x); n = Math.max(n, y); }
  return [w, s, e, n];
}

export function inRing([x, y]: LngLat, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!; const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const closeRing = (r: LngLat[]): LngLat[] => {
  const a = r[0], b = r[r.length - 1];
  return a && b && (a[0] !== b[0] || a[1] !== b[1]) ? [...r, a] : r;
};
export function ringArea(r: LngLat[]): number {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j]![0] * r[i]![1] - r[i]![0] * r[j]![1];
  return s / 2;
}
/** Area of a lon/lat ring in square metres. */
export const ringAreaM2 = (r: LngLat[]) => Math.abs(ringArea(r)) * M * M * Math.cos(((r[0]?.[1] ?? 0) * Math.PI) / 180);

/** Douglas-Peucker, for freehand outlines. */
export function simplify(points: LngLat[], tolerance: number): LngLat[] {
  if (points.length < 3) return points;
  const [ax, ay] = points[0]!; const [bx, by] = points[points.length - 1]!;
  const len = Math.hypot(bx - ax, by - ay);
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i]!;
    const d = len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
    if (d > far) { far = d; at = i; }
  }
  if (far <= tolerance) return [points[0]!, points[points.length - 1]!];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

/** Compact text form of an outline for the URL: 5-decimal deltas in base 36. */
export function encodeRing(ring: LngLat[]): string {
  let px = 0, py = 0;
  return ring.map(([x, y]) => {
    const a = Math.round(x * 1e5), b = Math.round(y * 1e5);
    const s = `${(a - px).toString(36)}~${(b - py).toString(36)}`; px = a; py = b; return s;
  }).join('_');
}
export function decodeRing(text: string): LngLat[] | null {
  let x = 0, y = 0;
  const out: LngLat[] = [];
  for (const pair of text.split('_')) {
    const m = pair.match(/^(-?[0-9a-z]+)~(-?[0-9a-z]+)$/);
    if (!m) return null;
    x += parseInt(m[1]!, 36); y += parseInt(m[2]!, 36);
    if (!Number.isFinite(x + y) || Math.abs(x) > 18e6 || Math.abs(y) > 9e6) return null;
    out.push([x / 1e5, y / 1e5]);
  }
  return out.length >= 3 && out.length <= 200 ? out : null;
}

type F = GeoJSON.Feature;
/** A traced site layout as map features. `part` tells the map how to paint each one. */
export function layoutFeatures(id: string, layout: SiteLayout, origin: LngLat): F[] {
  const ring = (r: LngLat[]) => closeRing(r.map((p) => toLngLat(p, origin)));
  const poly = (part: string, r: LngLat[], extra = {}): F => ({ type: 'Feature', properties: { id, part, ...extra }, geometry: { type: 'Polygon', coordinates: [ring(r)] } });
  return [
    poly('site', layout.boundary),
    ...layout.lawns.map((r) => poly('lawn', r)), ...layout.pools.map((r) => poly('pool', r)), ...layout.courts.map((r) => poly('court', r)),
    ...layout.roads.map((r): F => ({ type: 'Feature', properties: { id, part: 'road' }, geometry: { type: 'LineString', coordinates: r.path.map((p) => toLngLat(p, origin)) } })),
    ...layout.buildings.flatMap((b, i) => b.blocks.map((r) => poly('building', r, { height: b.height, name: b.name, kind: b.kind, order: i }))),
  ];
}
