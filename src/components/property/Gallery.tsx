'use client';
import { ChevronLeft, ChevronRight, ExternalLink, Images, Play, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import pictures from '@data/pictures.json';
import type { LngLat, Project, ProjectRecord } from '@/lib/types';
import { Aerial, IMAGERY_CREDIT } from '../ui/Aerial';
import { SitePlan } from '../scene/SitePlan';

interface Picture { src: string; title: string; by: string; licence: string; licenceUrl: string; page: string; /** A panorama to drag from side to side. */ wide?: boolean }
interface Shot { id: string; title: string; credit: ReactNode; pic: (big: boolean) => ReactNode; plain?: boolean }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const filmNote = (f: { filmed?: boolean }) => (f.filmed ? 'Filmed at the site.' : 'Artist’s views, not photos.');
const link = (href: string, t: string) => <a className="underline" href={href} target="_blank" rel="noreferrer">{t}</a>;

export function shotsOf(r: ProjectRecord, p: Project | null): Shot[] {
  const at: LngLat | null = r.lng !== null && r.lat !== null ? [r.lng, r.lat] : null, land = r.parcels.slice(0, 40).map((x) => x.ring);
  const above = (id: string, title: string, zoom?: number): Shot => ({ id, title, credit: IMAGERY_CREDIT, pic: (big) => <Aerial at={at!} land={land} zoom={zoom} sharp={big} label={`${r.name}: ${title.toLowerCase()}`} /> });
  const photos = ((pictures as Record<string, Picture[]>)[r.id] ?? []).map((x): Shot => ({ id: x.src, title: x.title, credit: <>Photo: {link(x.page, x.by)}, {link(x.licenceUrl, x.licence)}, resized</>, pic: (big) => big && x.wide ? <Look src={x.src} title={x.title} /> : <img src={big ? x.src : x.src.replace('.webp', '-s.webp')} alt={x.title} loading="lazy" decoding="async" className={`h-full w-full ${big ? 'object-contain' : 'object-cover'}`} /> }));
  const views = at ? [above('site', land.length ? 'The land from above, survey parcels outlined' : 'The land from above'), above('close', 'Closer, over the site', 18), above('streets', 'The streets around it', 15), above('city', 'Where it sits in the city', 12)] : [];
  const video: Shot[] = (r.details?.videos ?? []).map((film) => ({ id: `video-${film.id}`, title: film.title, credit: <>Video by {film.by}, on {link(`https://www.youtube.com/watch?v=${film.id}`, 'YouTube')}. {filmNote(film)}</>, pic: (big) => (big ? <Film id={film.id} title={film.title} /> : <span className="grid h-full place-items-center bg-accent-soft"><PlayDot /></span>) }));
  const plan: Shot[] = p?.layout ? [{ id: 'plan', title: 'Site plan, traced from the builder’s master plan', credit: <>Drawn by KONU from {link(p.source.url, 'the builder’s plan')}</>, plain: true, pic: () => <SitePlan layout={p.layout!} name={p.name} /> }] : [];
  return [...views.slice(0, 1), ...photos, ...plan, ...video, ...views.slice(1)];
}
/** One line under any group of pictures: whose they are, and that area photos are not the project. */
export function Credits({ id }: { id: string }) {
  const own = (pictures as Record<string, Picture[]>)[id] ?? [], who = [...new Map(own.map((x) => [x.by, x])).values()];
  return <>{who.length ? <>Area photos are of places nearby, not this project. Photos: {who.map((x) => <span key={x.by}>{link(x.page, x.by)}, {link(x.licenceUrl, x.licence)}. </span>)}</> : null}{IMAGERY_CREDIT}</>;
}
/** A panorama taller than the box is wide: drag it, or use the slider, to look left and right. */
function Look({ src, title }: { src: string; title: string }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ x: number; at: number } | null>(null), [at, setAt] = useState(50);
  const move = (e: PointerEvent) => { const f = from.current, b = box.current, i = b?.querySelector('img'); if (!f || !b || !i) return; const room = i.clientWidth - b.clientWidth; if (room > 0) setAt(Math.min(100, Math.max(0, f.at - ((e.clientX - f.x) / room) * 100))); };
  return (
    <div ref={box} className="relative h-full touch-none cursor-grab overflow-hidden active:cursor-grabbing" onPointerDown={(e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; from.current = { x: e.clientX, at }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={move} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
      <img src={src} alt={title} draggable={false} className="absolute top-0 h-full max-w-none select-none object-cover" style={{ left: `${at}%`, transform: `translateX(-${at}%)`, minWidth: '100%' }} />
      <label className="absolute inset-x-0 bottom-3 mx-auto flex w-[min(320px,80%)] items-center gap-3 rounded-full bg-card/95 px-4 py-1 text-sm font-medium"><span className="flex-none">Look around</span><input type="range" className="range" min={0} max={100} value={Math.round(at)} onChange={(e) => setAt(Number(e.target.value))} onKeyDown={(e) => e.stopPropagation()} aria-label="Look left and right" /></label></div>);
}
const PlayDot = () => <span className="grid size-16 place-items-center rounded-full bg-accent text-on-accent shadow-float"><Play size={26} fill="currentColor" className="translate-x-0.5" aria-hidden /></span>;
/** Nothing is asked of YouTube until someone presses play. */
export function Film({ id, title }: { id: string; title: string }) {
  const [on, setOn] = useState(false);
  return on ? <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <button type="button" className="grid h-full w-full place-content-center justify-items-center gap-3 bg-accent-soft" onClick={() => setOn(true)}><PlayDot /><span className="font-semibold">Play the video</span></button>;
}
/** Widths repeat big, small pair, tall, so the strip never reads as a row of equal boxes. */
const SPAN = ['row-span-2 w-[min(84vw,640px)]', 'w-[min(58vw,300px)]', 'w-[min(58vw,300px)]', 'row-span-2 w-[min(70vw,360px)]', 'w-[min(66vw,380px)]', 'w-[min(66vw,380px)]'];

/** Every picture we may show of a project, in one strip that scrolls sideways. A tap opens them full screen. */
export function Gallery({ r, p }: { r: ProjectRecord; p: Project | null }) {
  const shots = useMemo(() => shotsOf(r, p), [r, p]), strip = useRef<HTMLUListElement>(null), [open, setOpen] = useState<number | null>(null), [edge, setEdge] = useState({ start: true, end: false });
  const look = () => { const s = strip.current; if (s) setEdge({ start: s.scrollLeft < 8, end: s.scrollLeft + s.clientWidth > s.scrollWidth - 8 }); };
  useEffect(() => { const s = strip.current; if (!s) return; const ro = new ResizeObserver(look); ro.observe(s); return () => ro.disconnect(); }, []);
  if (!shots.length) return null;
  const go = (d: number) => strip.current?.scrollBy({ left: d * strip.current.clientWidth * 0.7, behavior: calm() ? 'auto' : 'smooth' });
  return (
    <section aria-label="Pictures" className="mt-4" data-testid="gallery">
      <div className="relative"><ul ref={strip} onScroll={look} className="scroll-x grid h-[clamp(280px,50dvh,440px)] snap-x snap-proximity grid-flow-col grid-rows-2 gap-2">{shots.map((s, i) => (
        <li key={s.id} className={`snap-start ${i === shots.length - 1 && !SPAN[i % 6]!.includes('row-span') && [1, 4].includes(i % 6) ? 'row-span-2 w-[min(70vw,380px)]' : SPAN[i % 6]}`}>
          <button type="button" className={`group relative block h-full w-full overflow-hidden rounded-card bg-sunk ${s.plain ? 'p-2 pb-9' : ''}`} onClick={() => setOpen(i)} aria-label={`Open picture ${i + 1} of ${shots.length}: ${s.title}`}><span className="block h-full w-full" aria-hidden>{s.pic(false)}</span><span className="absolute bottom-2 left-2 max-w-[calc(100%-16px)] truncate rounded-lg bg-card/95 px-2.5 py-1 text-left text-[13px] font-medium group-hover:text-accent">{s.title}</span></button></li>))}</ul>
        {[-1, 1].map((d) => (d < 0 ? edge.start : edge.end) ? null : <button key={d} type="button" onClick={() => go(d)} aria-label={d < 0 ? 'Earlier pictures' : 'More pictures'} className={`absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-card shadow-lift max-lg:hidden ${d < 0 ? 'left-2' : 'right-2'}`}>{d < 0 ? <ChevronLeft size={20} aria-hidden /> : <ChevronRight size={20} aria-hidden />}</button>)}</div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1"><button type="button" className="btn" onClick={() => setOpen(0)}><Images size={17} aria-hidden />All {shots.length} pictures</button>{r.lat !== null && r.lng !== null ? <a className="btn" href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${r.lat},${r.lng}`} target="_blank" rel="noreferrer"><span>360° street view<span className="max-sm:sr-only"> on Google</span></span><ExternalLink size={15} aria-hidden /></a> : null}<p className="text-[13px] text-ink-2"><Credits id={r.id} /></p></div>
      {open !== null ? <Viewer shots={shots} start={open} name={r.name} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}
export function Viewer({ shots, start, name, onClose }: { shots: Shot[]; start: number; name: string; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), track = useRef<HTMLDivElement>(null), thumbs = useRef<HTMLDivElement>(null), [at, setAt] = useState(start), s = shots[at]!;
  useEffect(() => { const d = box.current!; d.showModal(); track.current?.scrollTo({ left: start * track.current.clientWidth, behavior: 'instant' }); return () => d.close(); }, [start]);
  useEffect(() => { thumbs.current?.children[at]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm() ? 'auto' : 'smooth' }); }, [at]);
  const go = (n: number) => { const t = track.current; if (t && n >= 0 && n < shots.length) t.scrollTo({ left: n * t.clientWidth, behavior: calm() || Math.abs(n - at) > 1 ? 'instant' : 'smooth' }); };
  return (
    <dialog ref={box} aria-label={`Pictures of ${name}`} data-testid="viewer" onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(at + (e.key === 'ArrowRight' ? 1 : -1)); } }} className="fade fixed inset-0 h-dvh w-screen bg-page text-ink">
      <div className="flex h-full flex-col"><header className="flex items-center justify-between gap-4 py-2 pl-5 pr-2"><p aria-live="polite"><b>{s.title}</b><span className="ml-3 text-ink-2">{at + 1} of {shots.length}</span></p><button type="button" className="icon-btn" aria-label="Close pictures" onClick={onClose}><X size={22} aria-hidden /></button></header>
        <div className="relative min-h-0 flex-1"><div ref={track} className="scroll-x flex h-full snap-x snap-mandatory" onScroll={(e) => { const t = e.currentTarget, n = Math.round(t.scrollLeft / t.clientWidth); if (n !== at && shots[n]) setAt(n); }}>{shots.map((x, i) => <div key={x.id} className="h-full w-full flex-none snap-center px-2 lg:px-20" inert={i !== at}><div className={`h-full overflow-hidden rounded-card bg-sunk ${x.plain ? 'p-3' : ''}`}>{Math.abs(i - at) < 2 ? x.pic(true) : null}</div></div>)}</div>
          {[-1, 1].map((d) => shots[at + d] ? <button key={d} type="button" onClick={() => go(at + d)} aria-label={d < 0 ? 'Previous picture' : 'Next picture'} className={`absolute top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-card shadow-float ${d < 0 ? 'left-4' : 'right-4'}`}>{d < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}</button> : null)}</div>
        <p className="px-5 pt-2 text-[13px] text-ink-2">{s.credit}</p>
        <div ref={thumbs} className="scroll-x flex h-[84px] flex-none gap-2 p-2 lg:justify-center">{shots.map((x, i) => <button key={x.id} type="button" onClick={() => go(i)} aria-label={`Picture ${i + 1}: ${x.title}`} aria-current={i === at} className={`h-full flex-none overflow-hidden rounded-lg border-2 bg-sunk transition-[width] ${i === at ? 'w-28 border-accent' : 'w-16 border-transparent'}`}><span className="block h-full w-full" aria-hidden>{x.pic(false)}</span></button>)}</div></div>
    </dialog>
  );
}
