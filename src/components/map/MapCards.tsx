'use client';
import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { MapProvider } from '@/lib/map/provider';
import { placeOf } from '@/lib/register';
import { projectScene } from '@/lib/scene/spec';
import type { LngLat, ListingCard, Project, ProjectRecord } from '@/lib/types';
import { homeName, mainArea, monthOf, overall, priceText } from '@/lib/listing-text';
import type { Weights } from '@/lib/search-params';

import { useKept, useUi } from '@/lib/store';
import { openOverlay } from '@/lib/use-search';
import { LAND_KINDS } from '@/lib/land';
import { useDeeds } from '../property/DeedHistory';
import { formatArea, formatCentre } from '@/parcels/lib/geo.js';
import { Photos } from '../listing/Photos';
import { CardActions, openHome, ScoreChip } from '../listing/HomeCard';
import type { Parcel } from './useParcels';

/** Holds a card beside its pin and always inside the map. It never moves the map, so it never changes the search. On a phone it sits at the bottom. */
export function Anchored({ map, at, onClose, label, children, small }: { map: MapProvider; at: LngLat; onClose: () => void; label: string; children: ReactNode; small: boolean }) {
  const el = useRef<HTMLElement>(null), back = useRef<Element | null>(null), [lng, lat] = at;
  useLayoutEffect(() => {
    if (small) { if (el.current) el.current.style.transform = ''; return; } const place = () => { const n = el.current; if (!n) return; const p = map.project([lng, lat]), { width, height } = map.size(), w = n.offsetWidth, h = n.offsetHeight, gap = 26; let x = p.x + gap + 18; if (x + w > width - 12) x = p.x - w - gap - 18; if (x < 12) x = Math.min(width - w - 12, Math.max(12, p.x - w / 2)); const y = Math.min(height - h - 12, Math.max(12, p.y - h / 2)); n.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`; };
    place(); const ro = new ResizeObserver(place); if (el.current) ro.observe(el.current); const off = [map.on('move', place), map.on('resize', place)]; return () => { ro.disconnect(); off.forEach((f) => f()); };
  }, [map, lng, lat, small]);
  useEffect(() => { back.current = document.activeElement; const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { onClose(); (back.current as HTMLElement | null)?.focus?.(); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
  return (
    <section ref={el} aria-label={label} className={`z-40 ${small ? 'fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))]' : 'absolute left-0 top-0 w-[300px]'}`}>
      <div className="card pop relative max-h-[min(70dvh,560px)] overflow-y-auto shadow-float">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-1.5 top-1.5 z-20 grid size-11 place-items-center"><span className="grid size-8 place-items-center rounded-full bg-card shadow-lift"><X size={17} aria-hidden /></span></button>{children}
      </div>
    </section>
  );
}
const get = async (u: string, signal: AbortSignal) => { const r = await fetch(u, { signal }); if (!r.ok) throw new Error('This did not load.'); return r.json() as Promise<{ items: ListingCard[] }>; };

export function HomePreview({ id, known, weights }: { id: string; known: ListingCard | undefined; weights: Weights }) {
  const unit = useKept((s) => s.unit); const q = useQuery({ queryKey: ['card', id], enabled: !known, queryFn: ({ signal }) => get(`/api/listings?ids=${id}`, signal) }); const l = known ?? q.data?.items[0];
  if (!l) return <div className="p-3">{q.isError || q.data ? <p className="p-3 pr-12">This home did not load. Close this card and try again.</p> : <><div className="skeleton aspect-[3/2]" /><div className="skeleton mt-3 h-7 w-1/2" /><div className="skeleton mt-2 h-4 w-3/4" /></>}</div>;
  const area = mainArea(l, unit);
  return (
    <article data-testid="preview"><Photos ids={l.photos} title={l.title} eager href={`/property/${l.id}`} onOpen={(img) => openHome(l.id, img)} />
      <div className="px-4 pb-1 pt-3"><div className="flex items-center justify-between gap-2"><p className="display text-2xl">{priceText(l)}</p><ScoreChip value={overall(l, weights)} missing={l.scoresMissing} /></div>
        <p className="mt-1 font-semibold leading-snug">{homeName(l)}{area ? `, ${area.value} ${area.kind}` : ''}</p><p className="text-sm text-ink-2">{l.locality}{l.isDemo ? ' (demo data)' : ''}</p>
        <div className="-mx-2 mt-1 flex items-center justify-between"><a href={`/property/${l.id}`} className="link inline-flex min-h-11 items-center px-2" onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); openHome(l.id, e.currentTarget.closest('article')!.querySelector('img')); }}>See this home</a><CardActions l={l} /></div>
      </div></article>
  );
}
/** All units of one tower, lowest floor first. Units outside the current filters are marked. */
export function BuildingUnits({ id, inSearch }: { id: string; inSearch: Set<string> }) {
  const unit = useKept((s) => s.unit); const q = useQuery({ queryKey: ['building', id], queryFn: ({ signal }) => get(`/api/listings?building=${id}`, signal) }), items = (q.data?.items ?? []).filter((l) => inSearch.has(l.id)), all = q.data?.items.length ?? 0;
  return (
    <div className="p-4" data-testid="units"><h3 className="pr-10 text-xl">{items[0]?.buildingName ?? 'Homes in this building'}</h3><p className="mt-0.5 text-sm text-ink-2">{q.isPending ? 'Loading homes' : `${items.length} ${items.length === 1 ? 'home matches' : 'homes match'}${all > items.length ? ` of ${all} listed here` : ''}`}</p>
      <ul className="-mx-2 mt-2">{items.map((l, i) => { const a = mainArea(l, unit); return <li key={l.id} className="pop" style={{ animationDelay: `${Math.min(i, 8) * 25}ms`, animationFillMode: 'backwards' }}><button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-sunk" onClick={() => useUi.getState().set({ selected: l.id, building: null })}><span className="grid size-9 flex-none place-items-center rounded-lg bg-sunk text-sm font-semibold" title="Floor">{l.floor ?? '-'}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm">{homeName(l)}{a ? `, ${a.value} ${a.kind}` : ''}</span><span className="text-xs text-ink-2">Floor {l.floor}{l.facing ? `, ${l.facing} facing` : ''}</span></span><b className="display">{priceText(l)}</b></button></li>; })}</ul></div>
  );
}
const Soon = ({ children }: { children: ReactNode }) => <li className="flex justify-between gap-3 py-1.5 text-sm"><span>{children}</span><span className="text-ink-2">Coming soon</span></li>;
export function ParcelInfo({ p }: { p: Parcel }) {
  const deeds = useDeeds(p.gisId ? { parcel: p.gisId } : null), a = formatArea(p.sqm), c = formatCentre(p.centre) as { shown: string };
  return (
    <div className="p-4" data-testid="parcel"><p className="text-sm text-ink-2">{p.survey ? p.label : 'Parcel'}</p><h3 className="pr-10 text-3xl">{p.survey ?? 'No number'}</h3><p className="mt-1 text-sm">{p.place.join(', ')}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-sm">
        <div><dt className="text-ink-2">Area, approximate</dt><dd className="font-semibold">{a.acres}</dd></div><div><dt className="text-ink-2">Acres and guntas</dt><dd className="font-semibold">{a.acresGuntas}</dd></div>
        <div><dt className="text-ink-2">Square metres</dt><dd>{a.squareMetres}</dd></div><div><dt className="text-ink-2">GIS ID</dt><dd className="break-all">{p.gisId ?? 'Not recorded'}</dd></div>
        <div className="col-span-2"><dt className="text-ink-2">Centre point</dt><dd>{c.shown}</dd></div>{p.extras.map((e) => <div key={e.label}><dt className="text-ink-2">{e.label}</dt><dd>{e.value}</dd></div>)}
      </dl>
      <ul className="mt-3 border-t border-line pt-2"><li className="flex justify-between gap-3 py-1.5 text-sm"><span>Deed history</span><span className="text-ink-2" data-testid="parcel-deeds">{deeds.data ? (deeds.data.length ? `${deeds.data.length} on file` : 'None loaded') : deeds.isError ? 'Did not load' : p.gisId ? 'Looking' : 'None loaded'}</span></li>{deeds.data?.map((e) => <li key={e.id} className="py-0.5 text-sm text-ink-2">{e.year}, {LAND_KINDS[e.kind].toLowerCase()}{e.docNo ? ` ${e.docNo}` : ''}</li>)}<Soon>Zoning and land use</Soon><Soon>Approvals</Soon><Soon>Price guidance</Soon></ul>
      <p className="mt-2 text-xs text-ink-2">Measured from the map outline. {p.source}, not a legal boundary.</p></div>
  );
}
const HOW = { builder: 'The pin is the builder’s own position.', parcel: 'The pin is on the survey parcels named in the RERA filing.', filed: 'The pin is the point given in the RERA filing. It has not been matched to a survey parcel.', none: '' };
/** A project known only from the RERA register. */
export function RecordInfo({ r }: { r: ProjectRecord }) {
  return (
    <div className="p-4" data-testid="record"><p className="text-sm text-ink-2">Real project, for information</p><h3 className="pr-10 text-2xl">{r.name}</h3><p className="text-sm">{placeOf(r)}</p>
      <dl className="mt-3 grid gap-y-2 border-t border-line pt-3 text-sm"><div><dt className="text-ink-2">TG RERA number</dt><dd className="font-semibold">{r.rera?.number ?? 'Not found'}</dd></div><div><dt className="text-ink-2">Survey numbers</dt><dd className="line-clamp-3 font-semibold break-words">{r.survey?.text ?? 'Not published'}</dd></div></dl>
      <p className="mt-3 text-[13px] text-ink-2">{HOW[r.position]}</p><button type="button" className="btn btn-main mt-3 w-full" onClick={() => openOverlay({ kind: 'project', id: r.id })}>Open the legal record</button></div>
  );
}
export function ProjectInfo({ p, onFly }: { p: Project; onFly: () => void }) {
  return (
    <div className="p-4" data-testid="project"><p className="text-sm text-ink-2">Real project, for information</p><h3 className="pr-10 text-2xl">{p.name}</h3><p className="text-sm">{p.builder}, {p.locality}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line pt-3 text-sm">{[{ label: 'Status', value: p.status }, { label: 'TG RERA number', value: p.legal.rera ?? 'Not published' }, ...p.facts].slice(0, 6).map((f) => <div key={f.label}><dt className="text-ink-2">{f.label}</dt><dd className="font-semibold">{f.value}</dd></div>)}</dl>
      <div className="mt-3 grid gap-2">{projectScene(p) ? <button type="button" className="btn btn-main" onClick={onFly}>Fly into the site</button> : null}<button type="button" className="btn" onClick={() => openOverlay({ kind: 'project', id: p.id })}>Legal record and facts</button></div>
      <p className="mt-3 text-xs text-ink-2">Not listed for sale by KONU. Source: <a className="underline" href={p.source.url} target="_blank" rel="noreferrer">{p.source.name}</a>, checked {monthOf(p.checked)}.</p></div>
  );
}
export function useSmall(px = 1024) { const [s, set] = useState(false); useEffect(() => { const m = matchMedia(`(max-width: ${px - 1}px)`), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [px]); return s; }
