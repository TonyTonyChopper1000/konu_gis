'use client';
import { useEffect, useRef } from 'react';
import { layoutFeatures, toLngLat } from '@/lib/geo';
import type { LayerStyle, MapProvider } from '@/lib/map/provider';
import type { LngLat, Project } from '@/lib/types';
import type { Sun } from '@/lib/scene/sun';

const part = (...p: string[]) => ['in', ['get', 'part'], ['literal', p]];
const STYLE: LayerStyle[] = [
  { type: 'fill', minzoom: 12.5, clickable: true, filter: part('site', 'lawn', 'pool', 'court'), paint: { 'fill-color': ['match', ['get', 'part'], 'lawn', '#b7dcc0', 'pool', '#5fb8e8', 'court', '#a9b8e0', '#e6f2fb'], 'fill-opacity': ['*', 0.95, ['get', 'o']] } },
  { type: 'line', minzoom: 12.5, filter: part('road'), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#a9bccb', 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, 1, 18, 20], 'line-opacity': ['get', 'o'] } },
  { type: 'line', minzoom: 12.5, filter: part('site'), paint: { 'line-color': '#48607a', 'line-width': 1.6, 'line-opacity': ['get', 'o'] } },
];
// A thin slab, because an extrusion layer blends once: overlapping shadows do not get darker.
const SHADOW: LayerStyle[] = [{ type: 'fill-extrusion', minzoom: 13, paint: { 'fill-extrusion-color': '#12263a', 'fill-extrusion-height': 0.4, 'fill-extrusion-opacity': 0.28, 'fill-extrusion-vertical-gradient': false } }];
const BUILT: LayerStyle[] = [{ type: 'fill-extrusion', minzoom: 12.5, clickable: true, paint: { 'fill-extrusion-color': ['match', ['get', 'kind'], 'club', '#bcd6ea', '#ffffff'], 'fill-extrusion-height': ['*', ['max', 0.6, ['get', 'height']], ['get', 'o']], 'fill-extrusion-opacity': 0.96 } }];
const none: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export function hull(points: LngLat[]): LngLat[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o: LngLat, a: LngLat, b: LngLat) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: LngLat[]) => { const h: LngLat[] = []; for (const q of list) { while (h.length >= 2 && cross(h.at(-2)!, h.at(-1)!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
/** Ground shadow of each building block: its outline swept away from the sun. */
export function shadowsOf(projects: Project[], sun: Sun): GeoJSON.FeatureCollection {
  if (sun.altitude <= 1) return none; const len = 1 / Math.tan((Math.max(4, sun.altitude) * Math.PI) / 180), a = (sun.azimuth * Math.PI) / 180, [sx, sy] = [-Math.sin(a) * len, -Math.cos(a) * len];
  return { type: 'FeatureCollection', features: projects.flatMap((p) => (p.layout?.buildings ?? []).flatMap((b) => b.blocks.map((r): GeoJSON.Feature => { const h = hull([...r, ...r.map(([x, y]): LngLat => [x + sx * b.height, y + sy * b.height])]).map((q) => toLngLat(q, [p.lng, p.lat])); return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...h, h[0]!]] } }; }))) };
}

/** Draws each real project's site plan the first time it comes into view: ground, roads, then towers one by one. */
export function useProjects(map: MapProvider | null, projects: Project[], on: boolean, sun: Sun | null) {
  const grown = useRef(new Map<string, number>());
  useEffect(() => {
    if (!map) return; const known = grown.current; if (!on) { for (const k of ['project-ground', 'project-built']) map.setGeo(k, none, k === 'project-ground' ? STYLE : BUILT); return; }
    const feats = new Map(projects.filter((p) => p.layout).map((p) => [p.id, layoutFeatures(p.id, p.layout!, [p.lng, p.lat])])), quick = matchMedia('(prefers-reduced-motion: reduce)').matches; let frame = 0;
    const paint = (now: number) => {
      let busy = false; const ground: GeoJSON.Feature[] = [], built: GeoJSON.Feature[] = [];
      for (const [id, fs] of feats) {
        const t0 = known.get(id); if (t0 === undefined) continue; const t = quick ? 99 : (now - t0) / 1000, towers = Math.max(1, ...fs.map((f) => Number(f.properties!.order ?? 0) + 1)), step = 0.9 / towers;
        for (const f of fs) { const p = f.properties!, start = { site: 0, road: 0.18, lawn: 0.34, pool: 0.42, court: 0.42, building: 0.5 + Number(p.order ?? 0) * step }[p.part as string] ?? 0, k = Math.min(1, Math.max(0, (t - start) / 0.4)), o = 1 - (1 - k) ** 3; if (o < 1) busy = true; if (o > 0) (p.part === 'building' ? built : ground).push({ ...f, properties: { ...p, o } }); }
      }
      map.setGeo('project-ground', { type: 'FeatureCollection', features: ground }, STYLE); map.setGeo('project-built', { type: 'FeatureCollection', features: built }, BUILT);
      if (busy) frame = requestAnimationFrame(paint);
    };
    const look = () => { if (map.getView().zoom < 12.9) return; const [w, s, e, n] = map.getBounds(); let fresh = false; for (const p of projects) if (p.layout && !known.has(p.id) && p.lng > w && p.lng < e && p.lat > s && p.lat < n) { known.set(p.id, performance.now()); fresh = true; } if (fresh) { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); } };
    paint(performance.now()); look(); const off = map.on('rest', look); return () => { cancelAnimationFrame(frame); off(); };
  }, [map, projects, on]);
  useEffect(() => { map?.setGeo('project-shadow', on && sun ? shadowsOf(projects, sun) : none, SHADOW); }, [map, projects, on, sun]);
}
