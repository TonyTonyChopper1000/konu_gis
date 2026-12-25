'use client';
import { useMemo } from 'react';
import type { LngLat, SiteLayout } from '@/lib/types';
import type { Sun } from '@/lib/scene/sun';
import { centreOf } from '@/lib/scene/spec';
import { hull } from '../map/useProjects';

const line = (r: LngLat[]) => r.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${(-y).toFixed(1)}`).join('');
/** The site from above, drawn in the order it would be built: ground, roads, gardens, then each tower. */
export function SitePlan({ layout, sun, selected, onSelect, name }: { layout: SiteLayout; sun?: Sun; selected?: string; onSelect?: (id: string) => void; name: string }) {
  const [x0, y0, w, h] = useMemo(() => { const xs = layout.boundary.map((p) => p[0]), ys = layout.boundary.map((p) => -p[1]), pad = 24; return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2]; }, [layout]);
  const cast = (r: LngLat[], up: number) => { if (!sun || sun.altitude <= 1) return null; const l = up / Math.tan((Math.max(4, sun.altitude) * Math.PI) / 180), a = (sun.azimuth * Math.PI) / 180, dx = -Math.sin(a) * l, dy = -Math.cos(a) * l; return hull([...r, ...r.map(([x, y]): LngLat => [x + dx, y + dy])]); };
  const size = Math.max(w, h) / 46, step = Math.min(110, 1100 / layout.buildings.length);
  return (
    <svg viewBox={`${x0} ${y0} ${w} ${h}`} className="plan block h-full w-full" role="group" aria-label={`Site plan of ${name}, north is up`}>
      <path d={`${line(layout.boundary)}Z`} className="plan-draw" pathLength={1} fill="var(--plan-ground)" stroke="var(--ink-2)" strokeWidth={size / 7} />
      {layout.lawns.map((r, i) => <path key={i} d={`${line(r)}Z`} className="fade" style={{ animationDelay: '450ms', animationFillMode: 'backwards' }} fill="var(--plan-lawn)" />)}
      {layout.roads.map((r, i) => <path key={i} d={line(r.path)} className="plan-draw" pathLength={1} style={{ animationDelay: '250ms' }} fill="none" stroke="var(--plan-road)" strokeWidth={r.width * 0.8} strokeLinejoin="round" strokeLinecap="round" />)}
      {layout.pools.map((r, i) => <path key={i} d={`${line(r)}Z`} className="fade" style={{ animationDelay: '550ms', animationFillMode: 'backwards' }} fill="var(--plan-pool)" />)}
      {layout.courts.map((r, i) => <path key={i} d={`${line(r)}Z`} className="fade" style={{ animationDelay: '550ms', animationFillMode: 'backwards' }} fill="var(--plan-court)" />)}
      <g opacity={0.24} fill="#12263a">{layout.buildings.flatMap((b) => b.blocks.map((r, i) => { const s = cast(r, b.height); return s ? <path key={`${b.id}${i}`} d={`${line(s)}Z`} /> : null; }))}</g>
      {layout.buildings.map((b, i) => { const c = centreOf(b.blocks.flat()), on = b.id === selected; return (
        <g key={b.id} className={`plan-rise ${onSelect ? 'cursor-pointer' : ''}`} style={{ animationDelay: `${600 + i * step}ms`, transformOrigin: `${c[0]}px ${-c[1]}px` }} role={onSelect ? 'button' : undefined} tabIndex={onSelect ? 0 : undefined} aria-label={`${b.name}, ${b.floors} floors`} aria-pressed={onSelect ? on : undefined} onClick={() => onSelect?.(b.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(b.id); } }}>
          {b.blocks.map((r, k) => <path key={k} d={`${line(r)}Z`} fill={on ? 'var(--brand)' : b.kind === 'club' ? 'var(--plan-club)' : 'var(--plan-tower)'} stroke="var(--ink-2)" strokeWidth={size / 12} />)}
          <text x={c[0]} y={-c[1]} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight={650} fontFamily="var(--font-display)" fill={on ? '#fff' : 'var(--plan-text)'} stroke={on ? 'var(--brand)' : 'var(--plan-tower)'} strokeWidth={size / 4} paintOrder="stroke" className="pointer-events-none">{b.name.replace(/^(Tower|Block) /, '')}</text>
        </g>); })}
      <g transform={`translate(${x0 + w - size * 1.8} ${y0 + size * 2.2})`} fill="var(--ink-2)"><path d={`M0 ${-size * 1.4}L${size * 0.5} ${size * 0.3}L0 0L${-size * 0.5} ${size * 0.3}Z`} /><text y={size * 1.4} textAnchor="middle" fontSize={size * 0.9}>N</text></g>
    </svg>
  );
}
