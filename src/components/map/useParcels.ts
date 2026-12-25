'use client';
import { useEffect, useState } from 'react';
import { loadGhmcIndex, loadIndex, loadVillage, trimCache } from '@/parcels/lib/data.js';
import { boxesTouch, measure } from '@/parcels/lib/geo.js';
import type { LayerStyle, MapProvider } from '@/lib/map/provider';
import type { LngLat } from '@/lib/types';

/** The survey records already in this repository, drawn on the search map. Nothing in the data is changed. */
export interface Parcel { key: string; survey: string | null; label: string; gisId: string | null; place: string[]; sqm: number; centre: LngLat; source: string; shape: GeoJSON.Geometry; extras: { label: string; value: string }[] }
interface Village { id: number; label: string; count: number; box: [number, number, number, number]; ward?: string; block?: string; mandal: { label: string }; district: { label: string; layer: { id: string; numberLabel: string; extras: { column: string; label: string }[] } } }
interface Feature { id: number; properties: { s: string | null; v: number; i: number; g: string | null; l: string }; extra?: Record<string, unknown>; geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon }
interface Loaded { village: Village; features: Feature[] }

export const PARCEL_LINES_ZOOM = 13.6; export const PARCEL_POINTERS_ZOOM = 15.4;
const LINES: LayerStyle[] = [
  { type: 'fill', clickable: true, minzoom: PARCEL_LINES_ZOOM, paint: { 'fill-color': '#2b7fb5', 'fill-opacity': 0.03 } },
  { type: 'line', minzoom: PARCEL_LINES_ZOOM, paint: { 'line-color': '#4a94c4', 'line-width': ['interpolate', ['linear'], ['zoom'], 13.6, 0.4, 17, 1.4], 'line-opacity': 0.75 } },
];
const POINTERS: LayerStyle[] = [
  { type: 'circle', clickable: true, minzoom: PARCEL_POINTERS_ZOOM, paint: { 'circle-radius': 4, 'circle-color': '#ffffff', 'circle-stroke-color': '#1f6fa6', 'circle-stroke-width': 1.8 } },
  { type: 'symbol', clickable: true, minzoom: PARCEL_POINTERS_ZOOM, layout: { 'text-field': ['get', 's'], 'text-size': 11.5, 'text-offset': [0, 0.75], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#1d4e74', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } },
];
const PICKED: LayerStyle[] = [{ type: 'fill', paint: { 'fill-color': '#e00045', 'fill-opacity': 0.12 } }, { type: 'line', paint: { 'line-color': '#e00045', 'line-width': 2.6 } }];
const none: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const cache = new Map<number, Loaded>(); let tree: Promise<Village[]> | null = null;
/** Telangana's village records, plus the city's town survey where the state set has none. */
const villages = () => (tree ??= Promise.all([loadIndex(), loadGhmcIndex()]).then(([tg, city]) => [...(tg.villages as Village[]).filter(Boolean), ...(city.villages as Village[]).filter((v) => v?.district.layer.id === 'ts').map((v) => ({ ...v, id: v.id + 1_000_000, real: v }))]).catch((e) => { tree = null; throw e; }));

export function toParcel(villageKey: number, i: number): Parcel | null {
  const l = cache.get(villageKey), f = l?.features[i]; if (!l || !f) return null; const v = l.village, town = v.district.layer.id === 'ts', m = measure(f);
  return {
    key: `${villageKey}:${i}`, survey: f.properties.s || null, label: v.district.layer.numberLabel, gisId: f.properties.g || null, sqm: m.areaSqM, centre: m.centre as LngLat, shape: f.geometry,
    place: town ? [v.block, v.ward, v.mandal.label, 'Hyderabad'].filter((x): x is string => !!x) : [`${v.label} village`, `${v.mandal.label} mandal`, `${v.district.label} district`],
    source: town ? 'GHMC town survey mapping' : 'TGRAC reference mapping',
    extras: v.district.layer.extras.filter((e) => !['ward', 'block'].includes(e.column) && f.extra?.[e.column]).map((e) => ({ label: e.label, value: String(f.extra![e.column]) })),
  };
}
export type ParcelState = 'off' | 'zoom' | 'loading' | 'ready' | 'none' | 'failed';

export function useParcels(map: MapProvider | null, on: boolean, picked: Parcel | null): ParcelState {
  const [state, setState] = useState<ParcelState>('off');
  useEffect(() => {
    if (!map) return; let run = 0, dead = false;
    const draw = async () => {
      const mine = ++run;
      if (!on || map.getView().zoom < PARCEL_LINES_ZOOM) { map.setGeo('parcels', none, LINES); map.setGeo('parcel-points', none, POINTERS); setState(on ? 'zoom' : 'off'); return; }
      setState('loading');
      try {
        const box = map.getBounds(), near = (await villages()).filter((v) => boxesTouch(v.box, box)).sort((a, b) => a.count - b.count).slice(0, 14); if (dead || mine !== run) return;
        const loaded = (await Promise.all(near.map(async (v) => { const real = (v as Village & { real?: Village }).real ?? v; const hit = cache.get(v.id) ?? ((await loadVillage(real)) as unknown as Loaded); cache.set(v.id, { village: real, features: hit.features }); return { v, features: hit.features }; }))); if (dead || mine !== run) return;
        trimCache(new Set(near.map((v) => (v as Village & { real?: Village }).real?.id ?? v.id)));
        const shapes: GeoJSON.Feature[] = [], points: GeoJSON.Feature[] = [], pointers = map.getView().zoom >= PARCEL_POINTERS_ZOOM - 0.3;
        for (const { v, features } of loaded) features.forEach((f, i) => { const c = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0]![0]! : f.geometry.coordinates[0]![0]![0]!; if (c[0]! < box[0] - 0.02 || c[0]! > box[2] + 0.02 || c[1]! < box[1] - 0.02 || c[1]! > box[3] + 0.02) return; const properties = { v: v.id, i, s: f.properties.s ?? '' }; shapes.push({ type: 'Feature', properties, geometry: f.geometry }); if (pointers && f.properties.s) points.push({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: measure(f).centre } }); });
        map.setGeo('parcels', { type: 'FeatureCollection', features: shapes }, LINES); map.setGeo('parcel-points', { type: 'FeatureCollection', features: points }, POINTERS); setState(shapes.length ? 'ready' : 'none');
      } catch (error) { console.error('Survey records did not load', error); if (!dead && mine === run) setState('failed'); }
    };
    void draw(); const off = map.on('rest', () => void draw()); return () => { dead = true; off(); };
  }, [map, on]);
  useEffect(() => { map?.setGeo('parcel-picked', picked ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: picked.shape }] } : none, PICKED); }, [map, picked]);
  return state;
}
