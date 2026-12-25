'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ClusterPin, LngLat, SearchResponse } from '@/lib/types';
import { number, shortPrice } from '@/lib/format-inr';
import { groupByBuilding, placePins, type Mark } from '@/lib/map/pins';
import type { MapProvider } from '@/lib/map/provider';
import { useKept, useUi } from '@/lib/store';
import { Door } from '../ui/Logo';

export const NAMES_FROM = 12.6;
const DOTS = [{ type: 'circle' as const, clickable: true, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.2, 15, 5.5], 'circle-color': ['case', ['get', 'visited'], '#7f97ad', '#12263a'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.4 } }];
type Item = { key: string; at: LngLat; mark?: Mark; cluster?: ClusterPin };

/** Price pills and clusters are real buttons kept on the map with transforms; everything else is a dot drawn by the map. */
export function Pins({ map, pins, hidden, keepClear, onCluster }: { map: MapProvider; pins: SearchResponse['pins'] | null; hidden: boolean; keepClear: LngLat[]; onCluster: (c: ClusterPin) => void }) {
  const hovered = useUi((s) => s.hovered), selected = useUi((s) => s.selected), building = useUi((s) => s.building), visited = useKept((s) => s.visited), saved = useKept((s) => s.saved);
  const [stamp, setStamp] = useState(0); const nodes = useRef(new Map<string, HTMLDivElement>()), items = useRef<Item[]>([]);
  const marks = useMemo(() => (pins?.kind === 'points' ? groupByBuilding(pins.points) : []), [pins]);

  useEffect(() => {
    let frame = 0, z = map.getView().zoom;
    const move = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { for (const i of items.current) { const n = nodes.current.get(i.key), p = map.project(i.at); if (n) n.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`; } const now = map.getView().zoom; if (Math.abs(now - z) > 0.35) { z = now; setStamp((s) => s + 1); } }); };
    const rest = () => { z = map.getView().zoom; setStamp((s) => s + 1); };
    const off = [map.on('move', move), map.on('rest', rest), map.on('resize', rest)]; return () => { cancelAnimationFrame(frame); off.forEach((f) => f()); };
  }, [map]);

  const { shown, dots } = useMemo(() => {
    void stamp; if (!pins || hidden) return { shown: [] as Item[], dots: [] as Mark[] };
    if (pins.kind === 'clusters') return { shown: pins.clusters.map((c): Item => ({ key: `c${c.key}:${c.count}`, at: [c.lng, c.lat], cluster: c })), dots: [] as Mark[] };
    const r = placePins(marks, (a) => map.project(a), map.size(), map.getView().zoom, new Set([hovered, selected, building].filter((x): x is string => !!x)), keepClear.map((a) => { const p = map.project(a), named = map.getView().zoom >= NAMES_FROM; return { x: p.x - (named ? 56 : 15), y: p.y + 5, w: named ? 112 : 30, h: 30 }; }));
    return { shown: r.pills.map((m): Item => ({ key: m.key, at: m.at, mark: m })), dots: r.dots };
  }, [pins, marks, stamp, hovered, selected, building, map, hidden, keepClear]);
  useEffect(() => { items.current = shown; }, [shown]);
  useEffect(() => { const seen = new Set(visited); map.setGeo('dots', { type: 'FeatureCollection', features: dots.map((m) => ({ type: 'Feature', properties: { id: m.units[0]!.id, building: m.units.length > 1 ? m.key : '', visited: m.units.every((u) => seen.has(u.id)) }, geometry: { type: 'Point', coordinates: m.at } })) }, DOTS); }, [dots, map, visited]);

  const { width, height } = map.size(), set = useUi.getState().set;
  const order = new Map([...shown].map((i) => { const p = map.project(i.at); return [i.key, Math.hypot(p.x - width / 2, p.y - height / 2)] as const; }).sort((a, b) => a[1] - b[1]).map(([k], n) => [k, Math.min(300, n * 20)]));
  return createPortal(
    <div className="on-map" role="group" aria-label="Homes on the map">
      {shown.map((i) => {
        const p = map.project(i.at), m = i.mark, id = m?.units[0]!.id, many = !!m && m.units.length > 1;
        const hot = !!m && m.units.some((u) => u.id === hovered), picked = !!m && (m.key === building || m.units.some((u) => u.id === selected));
        return (
          <div key={i.key} className="pin" ref={(n) => { if (n) nodes.current.set(i.key, n); else nodes.current.delete(i.key); }} data-hot={hot} data-picked={picked} data-visited={!!m && m.units.every((u) => visited.includes(u.id))} data-new={!!m?.isNew && !many} data-unit={many} style={{ transform: `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`, '--in': `${order.get(i.key) ?? 0}ms` } as React.CSSProperties}>
            {i.cluster ? <button type="button" className="cluster pointer-events-auto" onClick={() => onCluster(i.cluster!)} aria-label={`${number(i.cluster.count)} homes here, middle price ${shortPrice(i.cluster.median)}. Zoom in`}><b>{number(i.cluster.count)}</b><span>{shortPrice(i.cluster.median)}</span></button>
              : m ? <button type="button" className="pill pointer-events-auto" aria-pressed={picked} onPointerEnter={(e) => { if (e.pointerType === 'mouse') set({ hovered: id! }); }} onPointerLeave={() => set({ hovered: null })} onFocus={() => set({ hovered: id! })} onBlur={() => set({ hovered: null })} onClick={() => set(many ? { building: m.key, selected: null } : { selected: id!, building: null })} aria-label={many ? `${m.units.length} homes in one building from ${shortPrice(m.price)}` : `Home at ${shortPrice(m.price)}${m.isNew ? ', new project' : ''}`}><Door />{many ? `${m.units.length} units` : shortPrice(m.price)}{!many && saved.includes(id!) ? <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-label="Saved"><path d="M12 21S3 15 3 8.500A5 5 0 0 1 12 6a5 5 0 0 1 9 2.500C21 15 12 21 12 21z" /></svg> : null}</button> : null}
          </div>
        );
      })}
    </div>, map.overlay(),
  );
}
