'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export const PEEK = 124;
type Stop = 'peek' | 'half' | 'full';
/** The phone list: a sheet over the map with three resting heights. Drag the handle, tap it, or use the arrow keys. */
export function Sheet({ head, children, stop, onStop }: { head: ReactNode; children: ReactNode; stop: Stop; onStop: (s: Stop) => void }) {
  const el = useRef<HTMLDivElement>(null), drag = useRef<{ y: number; from: number; t: number; last: number; v: number } | null>(null), [h, setH] = useState(700);
  useEffect(() => { const f = () => setH(innerHeight); f(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const full = h - 116, y = { peek: full - PEEK, half: full - Math.round(h * 0.52), full: 0 }[stop];
  useEffect(() => { document.documentElement.style.setProperty('--sheet', `${stop === 'full' ? PEEK : full - y}px`); return () => { document.documentElement.style.removeProperty('--sheet'); }; }, [y, full, stop]);
  const order: Stop[] = ['peek', 'half', 'full'], step = (d: number) => onStop(order[Math.max(0, Math.min(2, order.indexOf(stop) + d))]!);
  const end = () => { const d = drag.current; if (!d || !el.current) return; drag.current = null; el.current.style.transition = ''; const now = d.last - d.y + d.from, stops = { peek: full - PEEK, half: full - Math.round(h * 0.52), full: 0 }; el.current.style.transform = '';
    const aim = now + d.v * 180; onStop(order.reduce((a, b) => (Math.abs(stops[b] - aim) < Math.abs(stops[a] - aim) ? b : a))); };
  return (
    <section ref={el} data-stop={stop} aria-label="Results" className="fixed inset-x-0 bottom-0 z-30 flex flex-col rounded-t-[20px] bg-page shadow-float transition-transform duration-[340ms] ease-[var(--ease-out-soft)]" style={{ height: full, transform: `translateY(${y}px)` }}>
      <div className="flex-none touch-none px-4" onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button:not([data-grip]),a,input')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, from: y, t: e.timeStamp, last: e.clientY, v: 0 }; el.current!.style.transition = 'none'; }}
        onPointerMove={(e) => { const d = drag.current; if (!d) return; d.v = (e.clientY - d.last) / Math.max(1, e.timeStamp - d.t); d.t = e.timeStamp; d.last = e.clientY; el.current!.style.transform = `translateY(${Math.max(0, Math.min(full - 90, d.from + e.clientY - d.y))}px)`; }} onPointerUp={(e) => { const d = drag.current, tap = d && Math.abs(e.clientY - d.y) < 5; end(); if (tap) onStop(stop === 'full' ? 'peek' : stop === 'peek' ? 'half' : 'full'); }} onPointerCancel={end}>
        <button type="button" data-grip className="mx-auto grid h-6 w-24 place-items-center" aria-label={`List height: ${stop}. Use the up and down arrow keys`} onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); step(1); } if (e.key === 'ArrowDown') { e.preventDefault(); step(-1); } if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStop(stop === 'full' ? 'peek' : 'full'); } }}><i className="h-1 w-10 rounded-full bg-line-2" /></button>{head}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1" style={{ paddingBottom: y + 24 }} inert={stop === 'peek'}>{children}</div>
    </section>
  );
}
