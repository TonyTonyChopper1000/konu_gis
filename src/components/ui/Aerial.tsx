'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { boundsOf } from '@/lib/geo';
import type { LngLat } from '@/lib/types';

const TILE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const world = ([lng, lat]: LngLat, z: number): [number, number] => { const n = 256 * 2 ** z, s = Math.sin((lat * Math.PI) / 180); return [((lng + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n]; };
/** The land from above, with its survey parcels outlined when we know them. The same imagery as the map's satellite view. Loads only when it is near the screen. */
const NO_LAND: LngLat[][] = [];
export function Aerial({ at, land = NO_LAND, label, className = '', zoom, sharp }: { at: LngLat; land?: LngLat[][]; label: string; className?: string; /** Fixed zoom around the pin. Without it the view fits the land. */ zoom?: number; /** Twice the detail, for a large picture. */ sharp?: boolean }) {
  const box = useRef<SVGSVGElement>(null), [near, setNear] = useState(false), [bad, setBad] = useState<string[]>([]), [lng, lat] = at, k2 = sharp ? 2 : 1, W = 600 * k2, H = 400 * k2;
  useEffect(() => { const el = box.current; if (!el) return; const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(el); return () => io.disconnect(); }, []);
  const v = useMemo(() => {
    let z = (zoom ?? 17) + k2 - 1, mid: LngLat = [lng, lat]; const all = land.flat();
    if (all.length && zoom === undefined) { const [w, s, e, n] = boundsOf(all); mid = [(w + e) / 2, (s + n) / 2]; const size = (k: number) => { const a = world([w, n], k), b = world([e, s], k); return Math.max((b[0] - a[0]) / W, (b[1] - a[1]) / H); }; while (z > 11 && size(z) > 0.72) z--; }
    const [cx, cy] = world(mid, z), x0 = cx - W / 2, y0 = cy - H / 2, tiles: { k: string; x: number; y: number }[] = [];
    for (let x = Math.floor(x0 / 256); x * 256 < x0 + W; x++) for (let y = Math.floor(y0 / 256); y * 256 < y0 + H; y++) tiles.push({ k: `${z}/${y}/${x}`, x: x * 256 - x0, y: y * 256 - y0 });
    const pt = (p: LngLat) => { const [x, y] = world(p, z); return [x - x0, y - y0] as const; };
    return { tiles, pin: pt([lng, lat]), rings: land.map((r) => `M${r.map((p) => pt(p).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`) };
  }, [lng, lat, land, zoom, k2, W, H]);
  return (
    <svg ref={box} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label} className={`block h-full w-full bg-sunk ${className}`}>
      {near ? v.tiles.filter((t) => !bad.includes(t.k)).map((t) => <image key={t.k} href={`${TILE}/${t.k}`} x={t.x} y={t.y} width="256.500" height="256.500" onError={() => setBad((b) => [...b, t.k])} />) : null}
      {v.rings.map((d) => <path key={d} d={d} fill="#7cc8f5" fillOpacity=".22" stroke="#fff" strokeWidth={5 * k2} strokeLinejoin="round" />)}{v.rings.map((d) => <path key={d} d={d} fill="none" stroke="#0a68a6" strokeWidth={2.2 * k2} strokeLinejoin="round" />)}
      {v.rings.length ? null : <g transform={`translate(${v.pin[0]} ${v.pin[1]}) scale(${k2})`}><path d="M0 0C-5-9-13-15-13-25a13 13 0 0 1 26 0C13-15 5-9 0 0Z" fill="#0a68a6" stroke="#fff" strokeWidth="2.500" /><circle cy="-25" r="4.500" fill="#fff" /></g>}
    </svg>
  );
}
export const IMAGERY_CREDIT = 'Imagery © Esri, Maxar, Earthstar Geographics';
