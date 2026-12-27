'use client';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Bell, BookmarkPlus, Heart, LayoutGrid, Maximize, MessageCircleQuestion, Moon, ScrollText, SlidersHorizontal, Sun, Table2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Area, CostConfig, LngLat, Project, ProjectCard, ProjectsResponse, SearchResponse } from '@/lib/types';
import { SCORE_KEYS, SCORE_LABEL } from '@/lib/types';
import { boundsOf, decodeRing, encodeRing } from '@/lib/geo';
import { number, shortPrice } from '@/lib/format-inr';
import { boundsForView } from '@/lib/map/pins';
import type { MapProvider } from '@/lib/map/provider';
import { circle, PLACES, reachMetres } from '@/lib/places';
import { BUDGETS, filterChips, HAS, LAYOUTS, ORDERS, PAGE_SIZE, parseSearch, searchToQuery, SORTS, without, type Filters, type Layout, type Order, type Sort } from '@/lib/search-params';
import { apiQuery, FIRST, startFrame, startView, type Frame } from '@/lib/frame';
import { useKept, useUi } from '@/lib/store';
import { openOverlay, useSearch } from '@/lib/use-search';
import { useSmall } from '../map/MapCards';
import { HomeCard } from '../listing/HomeCard';
import { Rolling, Segmented } from '../ui/bits';
import { Drop } from '../ui/Drop';
import { Logo } from '../ui/Logo';
import { BhkFilter, FilterDrawer, PriceFilter, TypeFilter } from './Filters';
import { FindChip, ProjectChips, ProjectResults, useRegister } from './Projects';
import { SearchBox } from './SearchBox';
import { PEEK, Sheet } from './Sheet';

const MapStage = dynamic(() => import('../map/MapStage').then((m) => m.MapStage), { ssr: false, loading: () => <div className="absolute inset-0 grid place-items-center bg-sunk text-sm text-ink-2">Loading the map</div> });
const AskPanel = dynamic(() => import('./AskPanel').then((m) => m.AskPanel), { ssr: false });
const SavedPanel = dynamic(() => import('./SavedPanel').then((m) => m.SavedPanel), { ssr: false });
const SavedProjects = dynamic(() => import('./SavedProjects').then((m) => m.SavedProjects), { ssr: false });
const CompareTray = dynamic(() => import('./Compare').then((m) => m.CompareTray), { ssr: false });
const HomeTable = dynamic(() => import('./HomeTable').then((m) => m.HomeTable));
const Overlays = dynamic(() => import('../property/Overlays').then((m) => m.Overlays), { ssr: false });

export function SearchApp({ query, first, firstProjects, areas, projects, cost, homes }: { query: string; first: SearchResponse | null; firstProjects: ProjectsResponse | null; areas: Area[]; projects: Project[]; cost: CostConfig; homes: boolean }) {
  const [s, update] = useSearch(query), small = useSmall(), { filters, layout } = s;
  const [start] = useState(() => parseSearch(new URLSearchParams(query))), [view0] = useState(() => startView(start, areas)), [frame0] = useState(() => startFrame(start, areas)), [url0] = useState(() => apiQuery(start, frame0));
  const real = !homes || s.show === 'projects'; // `homes` is false until KONU has listed one
  const [frame, setFrame] = useState<Frame>(frame0), [pending, setPending] = useState<Frame | null>(null), [auto, setAuto] = useState(true), [drawing, setDrawing] = useState(false), [project, setProject] = useState<string | null>(null), [trouble, setTrouble] = useState(false), [ask, setAsk] = useState<string | null>(null), [stop, setStop] = useState<'peek' | 'half' | 'full'>('peek'), [told, setTold] = useState(''), [dark, setDark] = useState(false);
  const map = useRef<MapProvider | null>(null), list = useRef<HTMLDivElement>(null), timer = useRef(0), asks = useRef(0), wantArea = useRef<LngLat[] | null>(start.view ? null : start.draw ? decodeRing(start.draw) : (areas.find((a) => a.id === start.area)?.ring ?? null));
  const panel = useUi((x) => x.panel), overlay = useUi((x) => x.overlay), selected = useUi((x) => x.selected), ui = useUi.getState().set, savedCount = useKept((x) => (real ? x.projects.length + x.looks.length : x.saved.length + x.searches.length)), theme = useKept((x) => x.theme), compared = useKept((x) => x.compare.length > 0) && homes;
  const area = areas.find((a) => a.id === s.area) ?? null, showMap = small || real || layout === 'split' || layout === 'map', showList = !small && (real || layout !== 'map');
  const [mapWanted, setMapWanted] = useState(false); if (showMap && !mapWanted) setMapWanted(true);
  useEffect(() => { const f = () => setDark(document.documentElement.dataset.theme === 'dark'); f(); const m = new MutationObserver(f); m.observe(document.documentElement, { attributeFilter: ['data-theme'] }); return () => m.disconnect(); }, []);
  useEffect(() => { if (!told) return; const t = setTimeout(() => setTold(''), 3500); return () => clearTimeout(t); }, [told]);

  /* ---- the one query behind the count, the list, the pins and the histogram ---- */
  const url = apiQuery(s, frame);
  const q = useInfiniteQuery({
    queryKey: ['list', url], enabled: !real, initialPageParam: 0, placeholderData: keepPreviousData, initialData: first && url === url0 ? { pages: [first], pageParams: [0] } : undefined,
    queryFn: async ({ pageParam, signal }) => { const r = await fetch(`/api/search?${apiQuery(s, frame, pageParam)}`, { signal }); if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Search did not answer.'); return r.json() as Promise<SearchResponse>; },
    getNextPageParam: (_last, pages) => (pages.length * PAGE_SIZE < (pages[0]?.total ?? 0) ? pages.length : undefined),
  });
  const [firstRegister] = useState(() => (firstProjects ? { url: url0, data: firstProjects } : null)), reg = useRegister(s, frame, real, firstRegister), found = reg.data?.pages[0];
  const data = real ? null : (q.data?.pages[0] ?? null), items = useMemo(() => { const seen = new Set<string>(); return (q.data?.pages ?? []).flatMap((p) => p.items).filter((l) => !seen.has(l.id) && seen.add(l.id)); }, [q.data]), stale = q.isPlaceholderData;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q, more = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = more.current; if (!el || !hasNextPage) return; const io = new IntersectionObserver((e) => { if (e[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage(); }, { rootMargin: '700px' }); io.observe(el); return () => io.disconnect(); }, [hasNextPage, isFetchingNextPage, fetchNextPage, items.length, layout]);

  /* ---- map to search ---- */
  const read = useCallback((m: MapProvider): Frame => ({ bounds: m.getBounds({ bottom: small ? PEEK : 0 }), zoom: m.getView().zoom }), [small]);
  const autoRef = useRef(auto); useEffect(() => { autoRef.current = auto; }, [auto]);
  const rest = useCallback((m: MapProvider) => {
    clearTimeout(timer.current); timer.current = window.setTimeout(() => { const v = m.getView(), f = read(m); update({ view: { lng: v.lng, lat: v.lat, zoom: v.zoom } }, 'replace'); if (autoRef.current) { setFrame(f); setPending(null); } else setPending(f); }, 250);
  }, [read, update]);
  const ready = useCallback((m: MapProvider) => { map.current = m; const ring = wantArea.current; wantArea.current = null; if (ring) m.fit(boundsOf(ring), { ms: 0 }); else setFrame(read(m)); }, [read]);
  const goTo = (ring: LngLat[]) => { const b = boundsOf(ring); setPending(null); if (map.current && showMap) map.current.fit(b); else { setFrame({ bounds: b, zoom: 13 }); if (map.current) map.current.fit(b, { ms: 0 }); } };
  useEffect(() => { const back = () => { if (location.pathname !== '/search' || !map.current) return; const v = parseSearch(new URLSearchParams(location.search)).view, now = map.current.getView(); if (v && (Math.abs(v.zoom - now.zoom) > 0.05 || Math.hypot(v.lng - now.lng, v.lat - now.lat) > 0.0005)) map.current.moveTo(v, { ms: 350 }); }; addEventListener('popstate', back); return () => removeEventListener('popstate', back); }, []);
  useEffect(() => { if (selected && showList) document.getElementById(`home-${selected}`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [selected, showList]);

  /* ---- actions ---- */
  const setFilters = (p: Partial<Filters>) => { const next = Object.fromEntries(Object.entries({ ...filters, ...p }).filter(([, v]) => v !== undefined)) as Filters; ui({ selected: null, building: null }); setProject(null); update({ show: 'homes', find: '', has: [], filters: next }); list.current?.scrollTo({ top: 0 }); };
  const pickArea = (a: Area) => { update({ area: a.id, draw: null, view: null, find: '' }); goTo(a.ring); setProject(null); };
  const showReal = (p: Partial<typeof s> = {}) => { ui({ selected: null, building: null }); setProject(null); update({ show: 'projects', filters: { mode: 'buy' }, ...p }); list.current?.scrollTo({ top: 0 }); };
  const find = (t: string) => { showReal({ find: t, area: null, draw: null, has: [] }); if (small) setStop('half'); };
  const pickProject = (p: ProjectCard) => { const { lng, lat } = p; if (lng === null || lat === null) { openOverlay({ kind: 'project', id: p.id }); return; } setProject(p.id); ui({ selected: null, building: null }); map.current?.moveTo({ lng, lat, zoom: p.hasPlan ? 16 : 15.2 }, { ms: 1200 }); setStop('peek'); };
  const openAsk = (t: string | null) => { if (t) setAsk(`${++asks.current}:${t}`); ui({ panel: 'ask' }); };
  const applyAsk = (p: Partial<Filters>, id: string | null) => { const a = areas.find((x) => x.id === id); update({ show: 'homes', find: '', has: [], filters: { mode: filters.mode, ...p } as Filters, ...(a ? { area: a.id, draw: null, view: null } : {}) }); if (a) goTo(a.ring); if (small) ui({ panel: null }); };
  const save = () => { const chips = filterChips(filters, PLACES), name = [area?.name ?? (s.draw ? 'Drawn area' : 'This map area'), ...chips.map((c) => c.label)].slice(0, 4).join(', '); useKept.getState().addSearch({ id: crypto.randomUUID(), name: `${filters.mode === 'rent' ? 'Rent: ' : ''}${name}`, query: searchToQuery(s), bounds: frame.bounds.map((n) => n.toFixed(5)).join(), zoom: frame.zoom, alerts: true, seenAt: new Date().toISOString() }); setTold('Search saved. New homes will be marked under Saved.'); };
  const saveLook = () => { useKept.getState().addLook([s.find ? `“${s.find}”` : (area?.name ?? (s.draw ? 'Drawn area' : 'This map area')), ...(s.budget ? [`Up to ₹${s.budget} Cr`] : []), ...s.has.map((h) => HAS[h])].join(', '), searchToQuery(s)); setTold('Search saved. Find it under Saved.'); };
  const fly = (p: Project, m: MapProvider) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { openOverlay({ kind: 'project', id: p.id, fly: true }); return; }
    // The camera ends where the 3D scene begins: same side, same tilt. Touching the map stops the flight.
    let stopped = false; const halt = () => { stopped = true; m.stop(); }, el = document.querySelector('[data-testid=map]'); el?.addEventListener('pointerdown', halt, { once: true }); el?.addEventListener('wheel', halt, { once: true, passive: true });
    setProject(null); m.moveTo({ lng: p.lng, lat: p.lat, zoom: 17.3, pitch: 62, bearing: -35 }, { ms: 1600 }); setTimeout(() => { el?.removeEventListener('pointerdown', halt); el?.removeEventListener('wheel', halt); if (!stopped) openOverlay({ kind: 'project', id: p.id, fly: true }); }, 1620);
  };

  const chips = filterChips(filters, PLACES), total = data?.total ?? 0, rent = filters.mode === 'rent';
  const boundary = s.area || s.draw ? (
    <span className="inline-flex items-center rounded-full bg-accent-soft pl-3 text-sm font-medium text-accent" data-testid="boundary">{area ? `Inside ${area.name}` : 'Drawn area'}
      <button type="button" className="grid size-9 place-items-center" aria-label="Fit the area on the map" title="Fit area" onClick={() => { const r = s.draw ? decodeRing(s.draw) : area?.ring; if (r) goTo(r); }}><Maximize size={15} aria-hidden /></button>
      <button type="button" className="grid h-9 w-9 place-items-center" aria-label="Remove outline" title="Remove outline" onClick={() => update({ area: null, draw: null })}><X size={16} aria-hidden /></button></span>) : null;
  const count = <h1 className="text-[1.35rem]" aria-live="polite" data-testid="count">{q.isError ? 'Search did not answer' : <><Rolling value={total} format={number} /> {total === 1 ? 'home' : 'homes'} in this area</>}</h1>;
  const orderDrop = <Drop name="Sort projects" label={small ? 'Sort' : `Sort: ${ORDERS[s.order]}`} width={260}>{(close) => <div role="radiogroup" aria-label="Sort by">{(Object.keys(ORDERS) as Order[]).map((k) => <button key={k} type="button" role="radio" aria-checked={s.order === k} className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-left hover:bg-sunk aria-checked:font-semibold aria-checked:text-accent" onClick={() => { update({ order: k }); close(); }}>{ORDERS[k]}{s.order === k ? <span aria-hidden>✓</span> : null}</button>)}</div>}</Drop>;
  const title = s.find ? `Projects matching “${s.find}”` : area ? `${area.name} projects` : s.draw ? 'Projects in your area' : 'Hyderabad and Telangana projects';
  const realHead = !small ? (
    <div className="pb-4"><div className="flex items-end justify-between gap-4"><h1 className="text-[1.7rem]">{title}</h1><div className="flex flex-none gap-1 border-b border-line" role="group" aria-label="Show the list as">{([['split', 'Photos', LayoutGrid], ['table', 'Table', Table2]] as const).map(([k, t, Icon]) => { const on = (layout === 'table') === (k === 'table'); return <button key={k} type="button" aria-pressed={on} className={`-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-[3px] px-3 font-semibold ${on ? 'border-accent text-accent' : 'border-transparent text-ink-2 hover:text-ink'}`} onClick={() => update({ layout: k })}><Icon size={17} aria-hidden />{t}</button>; })}</div></div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5"><p aria-live="polite" data-testid="count">{reg.isError ? 'The records did not answer' : <><b><Rolling value={found?.total ?? 0} format={number} /></b> {found?.total === 1 ? 'project' : 'projects'} {s.find ? 'found' : 'in this area'}</>}</p>{orderDrop}{s.find ? <FindChip find={s.find} onClear={() => update({ find: '' })} /> : boundary}</div></div>
  ) : (
    <div className="pb-2"><div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1"><h1 className="text-[1.35rem]" aria-live="polite" data-testid="count">{reg.isError ? 'The records did not answer' : <><Rolling value={found?.total ?? 0} format={number} /> {found?.total === 1 ? 'project' : 'projects'} {s.find ? 'found' : 'in this area'}</>}</h1>{s.find ? <FindChip find={s.find} onClear={() => update({ find: '' })} /> : boundary}<span className="ml-auto">{orderDrop}</span></div>
      <p className="mt-0.5 text-sm text-ink-2">For information, not for sale.</p></div>);
  const sort = (
    <Drop name="Sort homes" label={small ? 'Sort' : SORTS[s.sort]} width={340}>{(close) => (
      <><div role="radiogroup" aria-label="Sort by">{(Object.keys(SORTS) as Sort[]).map((k) => <button key={k} type="button" role="radio" aria-checked={s.sort === k} className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-left hover:bg-sunk aria-checked:font-semibold aria-checked:text-accent" onClick={() => { update({ sort: k }); if (k !== 'recommended' && k !== 'score') close(); }}>{SORTS[k]}{s.sort === k ? <span aria-hidden>✓</span> : null}</button>)}</div>
        <div className="mt-3 border-t border-line pt-3"><p className="font-semibold">What matters to you</p><p className="mb-2 text-[13px] text-ink-2">Recommended and Overall score both use these weights.</p>{SCORE_KEYS.map((k) => <label key={k} className="grid grid-cols-[96px_1fr_16px] items-center gap-3 text-sm">{SCORE_LABEL[k]}<input type="range" className="range" min={0} max={5} value={s.weights[k]} onChange={(e) => { const w = { ...s.weights, [k]: Number(e.target.value) }; if (Object.values(w).some(Boolean)) update({ weights: w }, 'replace'); }} /><b>{s.weights[k]}</b></label>)}</div></>)}</Drop>);
  const headRow = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pb-3"><div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">{count}{boundary}</div><div className="flex items-center gap-2">{sort}<button type="button" className="chip" onClick={save}><BookmarkPlus size={16} aria-hidden /><span className="max-sm:sr-only">Save search</span></button></div>
      {data?.median ? <p className="w-full text-sm text-ink-2 max-lg:truncate">Middle {rent ? 'rent' : 'price'} {shortPrice(data.median)}{s.sort === 'recommended' ? '. Ranked by the scores you weight highest.' : ''}</p> : null}</div>);
  const empty = !q.isError && data && total === 0 ? (
    <div className="card p-6" data-testid="empty"><h2 className="text-xl">{chips.length ? 'No homes here with these filters' : 'No homes listed in this area'}</h2>{data.relax.length ? <><p className="mt-1">Removing one filter brings homes back:</p><ul className="mt-3 grid gap-2">{data.relax.map((r) => <li key={r.filter}><button type="button" className="btn w-full justify-between" onClick={() => update({ filters: without(filters, r.filter.split(',') as (keyof Filters)[]) })}><span className="truncate">Remove {r.label}</span><span className="text-accent">{number(r.total)} {r.total === 1 ? 'home' : 'homes'}</span></button></li>)}</ul></> : <p className="mt-1">{s.area || s.draw ? 'Remove the outline or zoom out to see more.' : 'Zoom out or move the map to see more.'}</p>}
      {s.area || s.draw ? <button type="button" className="btn mt-3" onClick={() => update({ area: null, draw: null })}>Remove outline</button> : <button type="button" className="btn mt-3" onClick={() => { map.current?.moveTo({ ...FIRST, zoom: 10.2 }); if (!map.current || !showMap) setFrame({ bounds: boundsForView({ ...FIRST, zoom: 10.2 }, 820, 760), zoom: 10.2 }); }}>Show the whole city</button>}</div>) : null;
  const results = real ? <ProjectResults q={reg} s={s} table={!small && layout === 'table'} selected={project} onPick={pickProject} onFind={(t) => update({ find: t })} onHas={(has) => update({ has, budget: null })} onCity={() => { update({ area: null, draw: null }); map.current?.moveTo({ ...FIRST, zoom: 10.2 }); if (!map.current || !showMap) setFrame({ bounds: boundsForView({ ...FIRST, zoom: 10.2 }, 820, 760), zoom: 10.2 }); }} /> : (
    <div className={`transition-opacity duration-200 ${stale ? 'opacity-55' : ''}`} aria-busy={stale}>
      {q.isError ? <div className="card mb-4 p-5"><p>{q.error.message}</p><button type="button" className="btn mt-3" onClick={() => void q.refetch()}>Try again</button></div> : null}{empty}
      {!small && layout === 'table' ? items.length ? <HomeTable items={items} weights={s.weights} sort={s.sort} onSort={(k) => update({ sort: k })} /> : null : <><h2 className="sr-only">Results</h2><div data-testid="cards" className={`grid grid-cols-1 gap-4 ${!small && layout === 'grid' ? 'sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2'}`}>{items.map((l, i) => <HomeCard key={l.id} l={l} weights={s.weights} eager={i < 2} explain={s.sort === 'recommended' && i < 3} />)}</div></>}
      <div ref={more} className="h-px" />{isFetchingNextPage ? <p className="py-6 text-center text-ink-2">Loading more homes</p> : !hasNextPage && items.length ? <p className="py-8 text-center text-sm text-ink-2">That is every home in this area.</p> : null}
    </div>);

  return (
    <div className="flex h-dvh flex-col overflow-hidden" data-testid="search">
      <a href="#homes" className="sr-only z-50 focus:not-sr-only focus:!fixed focus:left-3 focus:top-3 focus:rounded-lg focus:bg-card focus:!p-3">Skip to the list</a>
      <header className="z-30 flex-none max-lg:pointer-events-none max-lg:absolute max-lg:inset-x-0 max-lg:top-0 lg:border-b lg:border-line lg:bg-page">
        <div className="flex items-center gap-3 px-3 pt-2.5 max-lg:*:pointer-events-auto lg:gap-4 lg:px-5">
          <a href="/search" aria-label="KONU, start again" className="group flex h-11 items-center max-lg:rounded-full max-lg:bg-card max-lg:px-3 max-lg:shadow-lift"><Logo className="h-[18px] lg:h-6" /></a>
          <div className="flex min-w-0 flex-1 lg:max-w-xl max-lg:rounded-full max-lg:shadow-lift"><SearchBox areas={areas} onArea={pickArea} onProject={pickProject} onFind={find} onAsk={homes ? openAsk : undefined} /></div>
          <nav className="ml-auto flex items-center max-lg:hidden" aria-label="Main">
            {homes ? <button type="button" className="btn btn-plain" aria-pressed={panel === 'ask'} onClick={() => (panel === 'ask' ? ui({ panel: null }) : openAsk(null))}><MessageCircleQuestion size={18} aria-hidden />Ask</button> : null}
            <a href="/sources" className="btn btn-plain max-xl:hidden"><ScrollText size={18} aria-hidden />Sources</a>
            <button type="button" className="btn btn-plain" onClick={() => ui({ panel: 'saved' })}><Heart size={18} aria-hidden />Saved{savedCount ? <span className="rounded-full bg-accent px-1.5 text-xs text-on-accent">{savedCount}</span> : null}</button>
            <button type="button" className="icon-btn" aria-label={dark ? 'Use the light theme' : 'Use the dark theme'} title={theme === 'system' ? 'Following your device' : ''} onClick={() => useKept.getState().setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={19} aria-hidden /> : <Moon size={19} aria-hidden />}</button>
          </nav>
        </div>
        <div className="scroll-x flex items-center gap-2 px-3 py-2.5 max-lg:*:pointer-events-auto max-lg:*:flex-none max-lg:[&_.chip]:shadow-lift lg:px-5">
          {homes ? <div className="flex-none max-lg:rounded-xl max-lg:shadow-lift"><Segmented label="What to show" value={real ? 'projects' : filters.mode} onChange={(v) => (v === 'projects' ? showReal() : setFilters({ mode: v, minPrice: undefined, maxPrice: undefined }))} options={[{ id: 'projects', label: 'Projects' }, { id: 'buy', label: 'Buy' }, { id: 'rent', label: 'Rent' }]} /></div> : null}
          {real ? <><Drop name="Price" label={s.budget ? `Up to ₹${s.budget} Cr` : 'Price'} on={!!s.budget} width={240}>{(close) => <div role="radiogroup" aria-label="Most you want to pay">{[null, ...BUDGETS].map((b) => <button key={b ?? 0} type="button" role="radio" aria-checked={s.budget === b} className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 text-left hover:bg-sunk aria-checked:font-semibold aria-checked:text-accent" onClick={() => { update({ budget: b }); close(); }}>{b ? `Up to ₹${b} Cr` : 'Any price'}{s.budget === b ? <span aria-hidden>✓</span> : null}</button>)}<p className="mt-2 text-[13px] text-ink-2">Only projects with a known asking price can match.</p></div>}</Drop><ProjectChips has={s.has} onChange={(has) => update({ has })} /><button type="button" className="btn btn-main !min-h-9 !rounded-full max-lg:shadow-lift" onClick={saveLook}>Save search</button></> : <>
          <button type="button" className="chip lg:order-last" data-on={chips.length > 0 || undefined} onClick={() => ui({ panel: 'filters' })}><SlidersHorizontal size={15} aria-hidden />Filters{chips.length ? ` (${chips.length})` : ''}</button>
          <Drop name="Price" label="Price" on={filters.minPrice !== undefined || filters.maxPrice !== undefined} width={360}>{() => <PriceFilter f={filters} set={setFilters} histogram={data?.histogram ?? null} cost={cost} />}</Drop>
          <Drop name="Bedrooms" label="BHK" on={!!filters.bhk} width={300}>{() => <BhkFilter f={filters} set={setFilters} />}</Drop>
          <Drop name="Home type" label="Type" on={!!filters.type} width={320}>{() => <TypeFilter f={filters} set={setFilters} />}</Drop></>}
          <span className="contents lg:hidden">{homes ? <><button type="button" className="chip lg:!hidden" onClick={() => openAsk(null)}><MessageCircleQuestion size={15} aria-hidden />Ask</button></> : null}<button type="button" className="chip lg:!hidden" onClick={() => ui({ panel: 'saved' })}><Heart size={15} aria-hidden />Saved</button><a className="chip lg:!hidden" href="/sources"><ScrollText size={15} aria-hidden />Sources</a><button type="button" className="chip lg:!hidden" onClick={() => useKept.getState().setTheme(dark ? 'light' : 'dark')}>{dark ? 'Light theme' : 'Dark theme'}</button></span>
          <div className="scroll-x flex min-w-0 items-center gap-2 max-lg:hidden lg:order-last lg:flex-1">{(real ? [] : chips).map((c) => <button key={c.label} type="button" className="chip" onClick={() => update({ filters: without(filters, c.keys) })} aria-label={`Remove ${c.label}`}>{c.label}<X size={14} aria-hidden /></button>)}{!real && chips.length > 1 ? <button type="button" className="link px-2 text-sm" onClick={() => update({ filters: { mode: filters.mode } })}>Clear all</button> : null}</div>
          {real ? null : <div className="lg:order-last max-lg:hidden"><Drop name="Layout" label={`Layout: ${LAYOUTS[layout]}`} width={220}>{(close) => <div role="radiogroup" aria-label="Layout">{(Object.keys(LAYOUTS) as Layout[]).map((k) => <button key={k} type="button" role="radio" aria-checked={layout === k} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-sunk aria-checked:font-semibold aria-checked:text-accent" onClick={() => { update({ layout: k }); close(); }}><LayoutIcon kind={k} />{LAYOUTS[k]}</button>)}</div>}</Drop></div>}
        </div>
      </header>
      <main className="flex min-h-0 flex-1">
        {homes && panel === 'ask' ? <div className="w-[340px] flex-none max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:w-full"><AskPanel first={ask} areas={areas} onApply={applyAsk} onClose={() => ui({ panel: null })} /></div> : null}
        <div className={`relative min-w-0 flex-[1.15] ${showMap ? '' : 'hidden'}`}>
          {mapWanted ? <MapStage view={view0} dark={dark} small={small} hidden={!showMap} data={data} items={items} register={real ? (found?.points ?? null) : null} weights={s.weights} filters={filters} area={area} draw={s.draw} projects={projects} drawing={drawing} bottomInset={small ? PEEK : 0} project={project} setProject={setProject} onReady={ready} onRest={rest} onFail={() => setTrouble(true)} onDrawing={setDrawing} onDrawn={(r) => { setDrawing(false); update({ draw: encodeRing(r), area: null }); }} onFly={fly} /> : null}
          {!drawing && pending ? <button type="button" className="btn pop absolute left-1/2 top-3 z-20 -translate-x-1/2 shadow-float" onClick={() => { setFrame(pending); setPending(null); }}>Search this area</button> : null}
          {!drawing && !small ? <label className="card absolute left-3 top-3 z-10 flex min-h-11 cursor-pointer items-center gap-2.5 px-3.5 text-sm"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={auto} onChange={(e) => { setAuto(e.target.checked); if (e.target.checked && pending) { setFrame(pending); setPending(null); } }} />Search as I move the map</label> : null}
          {trouble ? <p role="status" className="card absolute bottom-10 left-1/2 z-20 flex w-max max-w-[88%] -translate-x-1/2 items-center gap-3 py-1 pl-4 text-sm max-lg:bottom-[calc(var(--sheet,124px)+12px)]">The street map did not load. The list and pins still work.<button type="button" className="icon-btn" aria-label="Close" onClick={() => setTrouble(false)}><X size={16} aria-hidden /></button></p> : null}
        </div>
        {showList ? <div id="homes" ref={list} className={`min-w-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 max-lg:hidden ${compared ? 'pb-24' : ''} ${real || layout === 'split' ? '' : 'mx-auto max-w-[1600px]'}`}>{real ? realHead : headRow}{results}</div> : null}
      </main>
      {small ? <Sheet stop={stop} onStop={setStop} head={real ? realHead : headRow}>{results}</Sheet> : null}
      <FilterDrawer open={panel === 'filters'} onClose={() => ui({ panel: null })} value={filters} onApply={(f) => { ui({ selected: null, building: null }); update({ filters: f }); }} countUrl={(f) => `/api/search?${apiQuery({ ...s, filters: f }, frame)}`} cost={cost}
        onDrawReach={(f) => { update({ filters: f }); const to = PLACES.find((p) => p.id === f.commuteTo); if (to) goTo(circle(to.at, reachMetres(f.commuteBy ?? 'car', f.commuteMax ?? 30))); }} />
      {real ? <SavedProjects open={panel === 'saved'} onClose={() => ui({ panel: null })} onOpen={(query) => { const n = parseSearch(new URLSearchParams(query)); setProject(null); update(n); const v = startView(n, areas); if (map.current) map.current.moveTo(v, { ms: 600 }); }} /> : <SavedPanel open={panel === 'saved'} onClose={() => ui({ panel: null })} onOpen={(x) => { ui({ panel: null }); const n = { ...parseSearch(new URLSearchParams(x.query)), show: 'homes' as const }; update(n); const b = x.bounds.split(',').map(Number) as Frame['bounds']; if (n.view && map.current) map.current.moveTo(n.view, { ms: 600 }); else setFrame({ bounds: b, zoom: x.zoom }); }} />}
      {homes && (!small || stop === 'peek' || compared) ? <CompareTray weights={s.weights} cost={cost} /> : null}
      <p role="status" className={told ? 'pop card fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 px-4 py-3 shadow-float' : 'sr-only'}>{told ? <Bell size={16} className="text-accent" aria-hidden /> : null}{told}</p>
      {overlay ? <Overlays overlay={overlay} projects={projects} weights={s.weights} /> : null}
    </div>
  );
}
function LayoutIcon({ kind }: { kind: Layout }) {
  const d = { split: 'M2 3h9v14H2zM13 3h5v6h-5zM13 11h5v6h-5z', map: 'M2 3h16v14H2z', grid: 'M2 3h7v6H2zM11 3h7v6h-7zM2 11h7v6H2zM11 11h7v6h-7z', table: 'M2 3h16v3H2zM2 8h16v3H2zM2 13h16v3H2z' }[kind];
  return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
