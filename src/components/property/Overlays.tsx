'use client';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { Area, CostConfig, Listing, ListingCard, Project, ProjectRecord } from '@/lib/types';
import type { Weights } from '@/lib/search-params';
import type { Overlay } from '@/lib/store';
import { closeOverlay } from '@/lib/use-search';
import { ProjectView } from './ProjectView';
import { PropertyView } from './PropertyView';

export async function getRecord(id: string, signal?: AbortSignal) { const x = await fetch(`/api/projects?id=${id}`, { signal }), j = (await x.json().catch(() => ({}))) as { record?: ProjectRecord; error?: string }; if (!x.ok || !j.record) throw new Error(j.error ?? 'This project did not load.'); return j.record; }
type Full = { listing: Listing; similar: ListingCard[]; cost: CostConfig; area: Area | null };
/** The home opens over the search as its own address. The search underneath keeps its map, scroll and filters. */
export function Overlays({ overlay, projects, weights }: { overlay: Overlay; projects: Project[]; weights: Weights }) {
  const box = useRef<HTMLDialogElement>(null), ghost = useRef<HTMLImageElement>(null), { from, id, kind } = overlay, project = projects.find((p) => p.id === id);
  useEffect(() => { const d = box.current!, was = document.activeElement as HTMLElement | null, title = document.title; d.showModal(); return () => { d.close(); document.title = title; was?.focus?.({ preventScroll: true }); }; }, []);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [id]);
  const q = useQuery({ queryKey: ['home', id], enabled: kind === 'property', queryFn: async ({ signal }) => { const r = await fetch(`/api/listings?id=${id}`, { signal }), j = (await r.json()) as Full & { error?: string }; if (!r.ok) throw new Error(j.error ?? 'This home did not load.'); return j; } });
  const rec = useQuery({ queryKey: ['record', id], enabled: kind === 'project', queryFn: ({ signal }) => getRecord(id, signal) });
  const name = kind === 'project' ? (project?.name ?? rec.data?.name) : q.data?.listing.title; useEffect(() => { if (name) document.title = `${name} | KONU`; }, [name]);
  // The card's picture grows into the gallery.
  useLayoutEffect(() => {
    const g = ghost.current; if (!g || !from) return; const hero = box.current!.querySelector<HTMLElement>('[data-hero]'), to = hero?.getBoundingClientRect(); if (!to || !to.width || matchMedia('(prefers-reduced-motion: reduce)').matches) { g.style.display = 'none'; return; }
    Object.assign(g.style, { left: `${to.x}px`, top: `${to.y}px`, width: `${to.width}px`, height: `${to.height}px`, transformOrigin: '0 0' });
    const a = g.animate([{ transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.w / to.width},${from.h / to.height})` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,.8,.3,1)' }); a.onfinish = () => g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => { g.style.display = 'none'; }).catch(() => {}); return () => a.cancel();
  }, [from]);
  return (
    <dialog ref={box} data-scroller data-testid="overlay" aria-label={name ?? 'Home'} onCancel={(e) => { e.preventDefault(); if (e.target === box.current) closeOverlay(); }} className="fixed inset-0 h-dvh w-screen overflow-y-auto overscroll-contain bg-page [--bar:56px]">
      <div className="fade">
        <div className="sticky top-0 z-30 flex h-14 items-center border-b border-line bg-page px-2 lg:px-6"><button type="button" className="btn btn-plain" onClick={closeOverlay}><ArrowLeft size={18} aria-hidden />Back to search</button></div>
        {kind === 'project' ? rec.data ? <ProjectView key={id} r={rec.data} p={project ?? null} fly={overlay.fly} /> : rec.isError ? <div className="mx-auto max-w-md p-10 text-center"><p>{rec.error.message}</p><button type="button" className="btn mt-4" onClick={() => void rec.refetch()}>Try again</button></div> : <div className="mx-auto max-w-[1180px] px-4 py-8 lg:px-8" aria-label="Loading"><div className="skeleton h-12 w-2/3" /><div className="skeleton mt-3 h-5 w-1/3" /><div className="skeleton mt-10 h-64" /></div>
          : q.isError ? <div className="mx-auto max-w-md p-10 text-center"><p>{q.error.message}</p><button type="button" className="btn mt-4" onClick={() => void q.refetch()}>Try again</button></div>
          : q.data ? <PropertyView key={id} l={q.data.listing} near={q.data.similar} cost={q.data.cost} area={q.data.area} weights={weights} />
          : <div className="mx-auto max-w-[1180px] px-4 lg:px-8" aria-label="Loading"><div className="skeleton my-3 h-11 w-72" /><div className="grid gap-2 md:grid-cols-[2fr_1fr]"><div data-hero className="aspect-[3/2] overflow-hidden rounded-card bg-sunk md:row-span-2">{from ? <img src={from.src} alt="" className="h-full w-full object-cover" /> : null}</div><div className="skeleton max-md:hidden" /><div className="skeleton max-md:hidden" /></div><div className="skeleton mt-8 h-10 w-2/3" /><div className="skeleton mt-3 h-5 w-1/3" /></div>}
      </div>
      {from ? <img ref={ghost} src={from.src} alt="" aria-hidden className="pointer-events-none fixed z-40 rounded-card object-cover" /> : null}
    </dialog>
  );
}
