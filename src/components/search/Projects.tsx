'use client';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Heart as HeartIcon, MapPinOff, X } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { number } from '@/lib/format-inr';
import { apiQuery, type Frame } from '@/lib/frame';
import { HAS, type Has, type SearchState } from '@/lib/search-params';
import type { ProjectCard, ProjectsResponse } from '@/lib/types';
import { openOverlay } from '@/lib/use-search';
import { useKept, type SavedProject } from '@/lib/store';
import { range } from '../property/Asking';
import { Aerial, IMAGERY_CREDIT } from '../ui/Aerial';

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

/** The heart. Kept in this browser. */
export function Heart({ p, className = '' }: { p: SavedProject; className?: string }) {
  const on = useKept((k) => k.projects.some((x) => x.id === p.id));
  return <button type="button" className={`grid size-11 place-items-center rounded-full bg-card text-ink shadow-lift transition-transform active:scale-90 ${className}`} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${p.name}`} onClick={() => useKept.getState().toggleProject(p)}><HeartIcon size={20} className={on ? 'text-brand' : ''} fill={on ? 'currentColor' : 'none'} aria-hidden /></button>;
}
const open = (e: React.MouseEvent, id: string) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openOverlay({ kind: 'project', id }); };
function ProjectPhoto({ p, on, onPick }: { p: ProjectCard; on: boolean; onPick: () => void }) {
  return (
    <li id={`project-${p.id}`} className={`card group relative flex flex-col overflow-hidden transition-shadow hover:shadow-float ${on ? 'outline-3 outline-accent' : ''}`}>
      <div className="relative aspect-[3/2] overflow-hidden bg-sunk">{p.lng !== null && p.lat !== null ? <Aerial at={[p.lng, p.lat]} land={p.land} label={`${p.name} from above`} /> : <div className="grid h-full place-items-center px-6 text-center text-sm text-ink-2"><span><MapPinOff size={22} className="mx-auto mb-2" aria-hidden />No dependable map position</span></div>}
        {p.status || p.hasPlan ? <span className="absolute left-3 top-3 rounded-md bg-card px-2 py-1 text-[13px] font-semibold shadow-lift">{p.status ?? 'Site plan'}</span> : null}</div>
      <div className="flex flex-1 flex-col px-4 pb-1 pt-3"><a href={`/project/${p.id}`} className="display order-2 text-[1.12rem] font-semibold leading-snug after:absolute after:inset-0" onClick={(e) => open(e, p.id)}>{p.name}</a>
        <p className={`order-1 ${p.price ? 'display text-[1.4rem] font-bold leading-tight' : 'text-sm text-ink-2'}`}>{p.price ? range(p.price) : 'Price not published'}</p>
        <p className="order-3 mt-1 text-sm">{p.homeTypes ? <b className="block font-semibold">{p.homeTypes}</b> : null}{[p.builder, p.place].filter(Boolean).join(', ')}</p>
        <dl className="order-4 mt-2 grid grid-cols-[52px_minmax(0,1fr)] gap-x-2 text-sm"><dt className="text-ink-2">RERA</dt><dd className={p.rera ? 'truncate font-semibold' : 'text-ink-2'}>{p.rera ?? 'Number not published'}</dd><dt className="text-ink-2">Survey</dt><dd className={p.survey ? 'truncate' : 'text-ink-2'}>{p.survey ?? 'Not published'}</dd></dl>
        <div className="order-5 mt-auto flex min-h-11 items-center justify-between text-sm">{p.lat !== null ? <button type="button" className="link relative z-10 -mx-2 inline-flex min-h-11 items-center px-2" onClick={onPick} aria-label={`Show ${p.name} on the map`}>Show on map</button> : null}{p.status && p.hasPlan ? <span className="text-ink-2">Has a site plan</span> : null}</div></div>
      <Heart p={p} className="absolute right-3 top-3 z-10" />
    </li>);
}
export function ProjectResults({ q, s, table, selected, onPick, onFind, onCity, onHas }: { q: Register; s: SearchState; table: boolean; selected: string | null; onPick: (p: ProjectCard) => void; onFind: (t: string) => void; onCity: () => void; onHas: (h: Has[]) => void }) {
  const data = q.data?.pages[0], items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]), more = useRef<HTMLDivElement>(null), { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => { const el = more.current; if (!el || !hasNextPage) return; const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage(); }, { rootMargin: '600px' }); io.observe(el); return () => io.disconnect(); }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length]);
  useEffect(() => { if (selected) document.getElementById(`project-${selected}`)?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  if (q.isError) return <div className="card p-5"><p>{q.error.message}</p><button type="button" className="btn mt-3" onClick={() => void q.refetch()}>Try again</button></div>;
  if (!data) return <div aria-label="Loading projects" className="grid gap-4 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-72" />)}</div>;
  return (
    <div className={`transition-opacity ${q.isPlaceholderData ? 'opacity-55' : ''}`} aria-busy={q.isPlaceholderData}>
      {!data.total ? <div className="card p-6" data-testid="empty"><h2 className="text-xl">{s.find ? `Nothing in the register matches “${s.find}”` : 'No registered projects in this area'}</h2><p className="mt-1">{s.find ? 'Try part of the project name, a village, or the RERA number that starts with P.' : s.has.length || s.budget ? 'Remove a filter, or look at a wider area.' : 'Zoom out or move the map to see more.'}</p><div className="mt-3 flex flex-wrap gap-2">{s.find ? <button type="button" className="btn" onClick={() => onFind('')}>Clear the search</button> : null}{s.has.length || s.budget ? <button type="button" className="btn" onClick={() => onHas([])}>Remove filters</button> : null}{!s.find ? <button type="button" className="btn" onClick={onCity}>Show the whole city</button> : null}</div></div> : null}
      <h2 className="sr-only">Projects</h2>
      {table && items.length ? <div className="scroll-x card"><table data-testid="project-table" className="w-full min-w-[760px] border-collapse text-left text-sm"><thead><tr className="border-b border-line-2 text-ink-2">{['Project', 'Asking price', 'Place', 'RERA number', 'Survey', 'Status'].map((h) => <th key={h} scope="col" className="px-3 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{items.map((p) => <tr key={p.id} id={`project-${p.id}`} className={`border-b border-line align-top last:border-0 hover:bg-sunk ${selected === p.id ? 'bg-accent-soft' : ''}`}><th scope="row" className="p-0 font-semibold"><a href={`/project/${p.id}`} className="block min-h-11 px-3 py-3" onClick={(e) => open(e, p.id)}>{p.name}</a></th><td className="whitespace-nowrap px-3 py-3 font-semibold">{p.price ? range(p.price) : <span className="font-normal text-ink-2">Not published</span>}</td><td className="px-3 py-3">{p.place}</td><td className="px-3 py-3">{p.rera ?? 'Not published'}</td><td className="max-w-[160px] truncate px-3 py-3">{p.survey ?? 'Not published'}</td><td className="px-3 py-3">{p.status ?? 'Not in the register'}</td></tr>)}</tbody></table></div>
        : <ul data-testid="projects" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{items.map((p) => <ProjectPhoto key={p.id} p={p} on={selected === p.id} onPick={() => onPick(p)} />)}</ul>}
      <div ref={more} className="h-px" />{isFetchingNextPage ? <p className="py-6 text-center text-ink-2">Loading more projects</p> : items.length && !hasNextPage ? <p className="max-w-[60ch] py-6 text-sm text-ink-2">{s.find ? 'That is every match.' : `That is every project here. ${number(data.unplaced)} more registered projects have no dependable map position. Search by name or RERA number to find them.`}</p> : null}
      {items.length ? <p className="pb-6 text-[13px] text-ink-2">Pictures show the land from above, not the finished building. Prices are what sellers ask on property portals, not quotes from KONU or the builder. {IMAGERY_CREDIT}. <a className="underline" href="/sources">Where the records come from</a></p> : null}
    </div>);
}
export const FindChip = ({ find, onClear }: { find: string; onClear: () => void }) => <button type="button" className="chip" data-on onClick={onClear} aria-label={`Stop looking for ${find}`}>“{find}”<X size={14} aria-hidden /></button>;
