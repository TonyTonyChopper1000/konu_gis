'use client';
import { Check, PenLine, Spline, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ringAreaM2, simplify } from '@/lib/geo';
import type { MapProvider } from '@/lib/map/provider';
import type { LngLat } from '@/lib/types';
import { Segmented } from '../ui/bits';

const LINE = [{ type: 'fill' as const, paint: { 'fill-color': '#0a68a6', 'fill-opacity': 0.09 } }, { type: 'line' as const, paint: { 'line-color': '#0a68a6', 'line-width': 2.5 } }];
export const outline = (rings: LngLat[][]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features: rings.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...r, r[0]!]] } })) });
export const OUTLINE_STYLE = LINE;

/** Draw by hand or point by point, then drag any corner. Undo steps back one change at a time. */
export function DrawTool({ map, start, onDone, onCancel }: { map: MapProvider; start: LngLat[] | null; onDone: (ring: LngLat[]) => void; onCancel: () => void }) {
  const [mode, setMode] = useState<'hand' | 'points'>('hand'); const [steps, setSteps] = useState<LngLat[][]>([start ?? []]); const [closed, setClosed] = useState(!!start); const [, tick] = useState(0);
  const ring = steps.at(-1)!, box = useRef<HTMLDivElement>(null), stroke = useRef<LngLat[]>([]), [live, setLive] = useState<LngLat[] | null>(null); const [moved, setMoved] = useState<{ i: number; at: LngLat } | null>(null);
  const push = (r: LngLat[]) => setSteps((s) => [...s, r]);
  useEffect(() => { map.setDrawing(true); const off = map.on('move', () => tick((n) => n + 1)); return () => { off(); map.setDrawing(false); }; }, [map]);
  const undo = () => { if (steps.length > 1) { setSteps((s) => s.slice(0, -1)); if (steps.at(-2)!.length < 3) setClosed(false); } };
  const at = (e: { clientX: number; clientY: number }): LngLat => { const r = box.current!.getBoundingClientRect(); return map.unproject(e.clientX - r.x, e.clientY - r.y); };
  const px = (q: LngLat) => map.project(q); const view = moved ? ring.map((q, i) => (i === moved.i ? moved.at : q)) : ring, line = live ?? view;
  const path = line.map((q, i) => { const s = px(q); return `${i ? 'L' : 'M'}${s.x.toFixed(1)} ${s.y.toFixed(1)}`; }).join('') + (closed && !live ? 'Z' : '');
  const ready = closed && ring.length >= 3 && ringAreaM2(ring) > 2000;
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); if (e.key === 'Enter' && ring.length >= 3 && !closed) setClosed(true); if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return (
    <div ref={box} className="absolute inset-0 z-30 touch-none" style={{ cursor: closed ? 'default' : 'crosshair' }} data-testid="draw-surface"
      onPointerDown={(e) => { if (closed || (e.target as HTMLElement).closest('button,[data-bar]')) return; e.currentTarget.setPointerCapture(e.pointerId); if (mode === 'hand') { stroke.current = [at(e)]; setLive(stroke.current); } else { const q = at(e), first = ring[0] && px(ring[0]), s = px(q); if (first && ring.length >= 3 && Math.hypot(first.x - s.x, first.y - s.y) < 16) setClosed(true); else push([...ring, q]); } }}
      onPointerMove={(e) => { if (moved) { setMoved({ ...moved, at: at(e) }); return; } if (!live) return; stroke.current = [...stroke.current, at(e)]; setLive(stroke.current); }}
      onPointerUp={() => { if (moved) { push(view); setMoved(null); return; } if (!live) return; const { zoom } = map.getView(); const r = simplify(stroke.current, (360 / (512 * 2 ** zoom)) * 5).slice(0, 120); setLive(null); if (r.length >= 4) { push(r.slice(0, -1).length >= 3 ? r : r); setClosed(true); } }}>
      <svg className="pointer-events-none absolute inset-0 h-full w-full"><path d={path} fill={closed || live ? 'var(--accent)' : 'none'} fillOpacity={0.12} stroke="var(--accent)" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" /></svg>
      {!live ? view.map((q, i) => { const s = px(q); return <button key={i} type="button" aria-label={`Corner ${i + 1}. Drag to move, or use the arrow keys`} className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: s.x, top: s.y, cursor: 'grab' }} onPointerDown={(e) => { if (!closed) { if (i === 0 && ring.length >= 3) setClosed(true); return; } e.stopPropagation(); box.current!.setPointerCapture(e.pointerId); setMoved({ i, at: q }); }}
        onKeyDown={(e) => { const d = { ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0] }[e.key]; if (!d) return; e.preventDefault(); push(ring.map((c, j) => (j === i ? map.unproject(s.x + d[0]!, s.y + d[1]!) : c))); }}><i className="size-3.5 rounded-full border-2 border-accent bg-card shadow-lift" /></button>; }) : null}
      <div data-bar className="card pop absolute left-1/2 top-3 flex w-max max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center gap-2 p-2">
        {!closed ? <Segmented label="How to draw" value={mode} onChange={(m) => { setMode(m); setSteps([[]]); }} options={[{ id: 'hand', label: <><PenLine size={15} aria-hidden />Freehand</> }, { id: 'points', label: <><Spline size={15} aria-hidden />Points</> }]} /> : <span className="px-2 text-sm">Drag a corner to adjust</span>}
        <button type="button" className="icon-btn" onClick={undo} disabled={steps.length < 2} aria-label="Undo"><Undo2 size={18} aria-hidden /></button>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label="Cancel drawing"><X size={18} aria-hidden /></button>
        <button type="button" className="btn btn-main" disabled={!ready} onClick={() => onDone(ring)}><Check size={17} aria-hidden />Search here</button>
      </div>
    </div>
  );
}
