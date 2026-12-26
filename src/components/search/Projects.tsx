'use client';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { MapPinOff, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { number } from '@/lib/format-inr';
import { apiQuery, type Frame } from '@/lib/frame';
import { HAS, type Has, type SearchState } from '@/lib/search-params';
import type { ProjectCard, ProjectsResponse } from '@/lib/types';
import { openOverlay } from '@/lib/use-search';

const PAGE = 40;
/** Real projects for the current map area, or for the words being looked up. */
export function useRegister(s: SearchState, frame: Frame, on: boolean, first: { url: string; data: ProjectsResponse } | null) {
  const url = apiQuery(s, frame);
  return useInfiniteQuery({
    queryKey: ['projects', url], enabled: on, initialPageParam: 0, placeholderData: keepPreviousData, initialData: first && url === first.url ? { pages: [first.data], pageParams: [0] } : undefined,
    queryFn: async ({ pageParam, signal }) => { const r = await fetch(`/api/projects?${apiQuery(s, frame, pageParam)}`, { signal }); if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The project records did not answer.'); return r.json() as Promise<ProjectsResponse>; },
    getNextPageParam: (_l, pages) => (pages.length * PAGE < (pages[0]?.total ?? 0) ? pages.length : undefined),
  });
}
type Register = ReturnType<typeof useRegister>;

export const ProjectChips = ({ has, onChange }: { has: Has[]; onChange: (h: Has[]) => void }) => <>{(Object.keys(HAS) as Has[]).map((k) => { const on = has.includes(k); return <button key={k} type="button" className="chip" aria-pressed={on} data-on={on || undefined} onClick={() => onChange(on ? has.filter((x) => x !== k) : [...has, k])}>{HAS[k]}</button>; })}</>;

export function ProjectResults({ q, s, wide, selected, onPick, onFind, onCity, onHas }: { q: Register; s: SearchState; wide: boolean; selected: string | null; onPick: (p: ProjectCard) => void; onFind: (t: string) => void; onCity: () => void; onHas: (h: Has[]) => void }) {
  const data = q.data?.pages[0], items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]), more = useRef<HTMLDivElement>(null), { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => { const el = more.current; if (!el || !hasNextPage) return; const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage(); }, { rootMargin: '600px' }); io.observe(el); return () => io.disconnect(); }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length]);
  useEffect(() => { if (selected) document.getElementById(`project-${selected}`)?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  if (q.isError) return <div className="card p-5"><p>{q.error.message}</p><button type="button" className="btn mt-3" onClick={() => void q.refetch()}>Try again</button></div>;
  if (!data) return <div aria-label="Loading projects" className="grid gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}</div>;
  return (
    <div className={`transition-opacity ${q.isPlaceholderData ? 'opacity-55' : ''}`} aria-busy={q.isPlaceholderData}>
      {!data.total ? <div className="card p-6" data-testid="empty"><h2 className="text-xl">{s.find ? `Nothing in the register matches “${s.find}”` : 'No registered projects in this area'}</h2><p className="mt-1">{s.find ? 'Try part of the project name, a village, or the RERA number that starts with P.' : s.has.length ? 'Remove a filter, or look at a wider area.' : 'Zoom out or move the map to see more.'}</p><div className="mt-3 flex flex-wrap gap-2">{s.find ? <button type="button" className="btn" onClick={() => onFind('')}>Clear the search</button> : null}{s.has.length ? <button type="button" className="btn" onClick={() => onHas([])}>Remove filters</button> : null}{!s.find ? <button type="button" className="btn" onClick={onCity}>Show the whole city</button> : null}</div></div> : null}
      <h2 className="sr-only">Projects</h2>
      <ul data-testid="projects" className={`border-line ${wide ? 'grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3' : 'grid gap-x-6 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2'}`}>{items.map((p) => (
        <li key={p.id} id={`project-${p.id}`} className={`relative border-b border-line py-4 ${selected === p.id ? 'before:absolute before:inset-y-2 before:-left-3 before:w-[3px] before:rounded-full before:bg-accent' : ''}`}>
          <a href={`/project/${p.id}`} className="block text-lg font-semibold leading-snug after:absolute after:inset-0" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openOverlay({ kind: 'project', id: p.id }); }}>{p.name}</a>
          <p className="text-sm text-ink-2">{[p.builder, p.place].filter(Boolean).join(', ')}</p>
          <dl className="mt-2 grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-sm"><dt className="text-ink-2">RERA</dt><dd className={p.rera ? 'font-semibold' : 'text-ink-2'}>{p.rera ?? 'Number not published'}</dd><dt className="text-ink-2">Survey</dt><dd className={p.survey ? 'truncate' : 'text-ink-2'}>{p.survey ?? 'Not published'}</dd></dl>
          <div className="mt-1.5 flex min-h-8 flex-wrap items-center gap-x-3 text-sm">{p.status ? <span>{p.status}</span> : null}{p.hasPlan ? <span className="text-accent">Site plan</span> : null}{p.lat === null ? <span className="inline-flex items-center gap-1.5 text-ink-2"><MapPinOff size={14} aria-hidden />No dependable map position</span> : <button type="button" className="link relative z-10 -mx-2 inline-flex min-h-11 items-center px-2" onClick={() => onPick(p)} aria-label={`Show ${p.name} on the map`}>Show on map</button>}</div></li>))}</ul>
      <div ref={more} className="h-px" />{isFetchingNextPage ? <p className="py-6 text-center text-ink-2">Loading more projects</p> : items.length && !hasNextPage ? <p className="max-w-[60ch] py-6 text-sm text-ink-2">{s.find ? 'That is every match.' : `That is every project here. ${number(data.unplaced)} more registered projects have no dependable map position. Search by name or RERA number to find them.`} <a className="underline" href="/sources">Where this comes from</a></p> : null}
    </div>);
}
export const FindChip = ({ find, onClear }: { find: string; onClear: () => void }) => <button type="button" className="chip" data-on onClick={onClear} aria-label={`Stop looking for ${find}`}>“{find}”<X size={14} aria-hidden /></button>;
