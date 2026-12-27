'use client';
import { ExternalLink, Heart } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Project, ProjectRecord } from '@/lib/types';
import { monthOf } from '@/lib/listing-text';
import { projectScene } from '@/lib/scene/spec';
import { readSceneLink, SceneStage } from '../scene/SceneStage';
import { SitePlan } from '../scene/SitePlan';
import { EnquiryPanel } from './Enquiry';
import { Aerial, IMAGERY_CREDIT } from '../ui/Aerial';
import { useKept, type SavedProject } from '@/lib/store';
import { AskingPrices, Living, range } from './Asking';
import { fullPrice } from '@/lib/format-inr';
import { LegalRecord } from './LegalRecord';
import { placeOf } from '@/lib/register';

/** A real project: its legal record, public facts with their source, and the traced site plan when the builder published one. Never offered for sale. */
export function ProjectView({ r, p, scene, fly }: { r: ProjectRecord; p: Project | null; scene?: string | null; fly?: boolean }) {
  const spec = useMemo(() => (p ? projectScene(p) : null), [p]), link = useMemo(() => readSceneLink(scene ?? null), [scene]), [ask, setAsk] = useState(false), [tower, setTower] = useState<string | null>(null), b = p?.layout?.buildings.find((x) => x.id === tower), blocks = p?.layout?.buildings.filter((x) => x.kind !== 'club') ?? [];
  const land = useMemo(() => r.parcels.slice(0, 40).map((x) => x.ring), [r.parcels]), sections = [['overview', 'Overview'], ...(p ? [['facts-s', 'Facts']] : []), ...(r.asking ? [['price-s', 'Prices']] : []), ...(r.details?.amenities.length ? [['amenities-s', 'Amenities']] : []), ...(r.details?.travel.length ? [['nearby-s', 'Nearby']] : []), ['legal', 'Legal record'], ['deeds', 'Deed history'], ['checks', 'Checks'], ...(p?.layout ? [['plan-s', 'Site plan']] : [])] as [string, string][];
  const actions = <div className="grid gap-2 sm:max-lg:grid-cols-3"><button type="button" className="btn btn-main" onClick={() => setAsk(true)}>Ask KONU about it</button><SaveButton p={{ id: r.id, name: r.name, place: placeOf(r) }} />{r.lat !== null && r.lng !== null ? <a className="btn" href={`/search?at=${r.lat.toFixed(5)},${r.lng.toFixed(5)},15.80`}>Show on the map</a> : null}</div>;
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-16 lg:px-8" data-testid="project-page">
      {p && spec && fly ? <div className="fade pt-3"><SceneStage spec={spec} layout={p.layout} autoOpen link={link} linkPath={`/project/${p.id}`} tall /></div> : null}
      {!fly && r.lng !== null && r.lat !== null ? <figure className="relative mt-4 h-[min(52dvh,440px)] overflow-hidden rounded-card"><Aerial at={[r.lng, r.lat]} land={land} label={`${r.name} from above${land.length ? ', with its survey parcels outlined' : ''}`} /><figcaption className="absolute bottom-0 right-0 rounded-tl-lg bg-card/95 px-2.5 py-1 text-[12px] text-ink-2">Land from above. {IMAGERY_CREDIT}</figcaption></figure> : null}
      <nav aria-label="Sections" className="scroll-x sticky top-[var(--bar,0px)] z-20 -mx-4 mt-2 flex gap-1 border-b border-line bg-page px-4 lg:mx-0 lg:px-0">{sections.map(([id, t]) => <button key={id} type="button" className="min-h-12 flex-none whitespace-nowrap border-b-[3px] border-transparent px-3 font-semibold text-ink-2 hover:border-accent hover:text-accent" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{t}</button>)}</nav>
      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_320px]"><div>
      <header id="overview" className="scroll-mt-32 py-8"><h1 className="text-4xl lg:text-5xl">{r.name}</h1><p className="mt-2 text-lg">{[r.builder, placeOf(r)].filter(Boolean).join(', ')}.{r.status ? ` ${r.status}.` : ''}</p>
        <div className="mt-4" data-testid="price">{r.asking ? <><p className="display text-3xl font-bold">{range(r.asking)}</p><p className="text-sm text-ink-2">Asking price on {r.asking.source.name}, {monthOf(r.asking.updated)}{r.asking.perSqft ? `, about ${fullPrice(r.asking.perSqft)} per sq ft` : ''}</p></> : <p className="text-ink-2">We have not found a dependable price for this project.</p>}</div>
        <p className="mt-3 max-w-[64ch]">{p ? 'This is a real project, shown for information. KONU does not list it for sale.' : 'This is a real project from TG RERA’s public register, shown for information. KONU does not list it for sale. The register does not give prices, photos or floor plans.'}</p>
        {r.note ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">{r.note}</p> : null}{r.position === 'none' ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">There is no pin for this project. The map point in its RERA filing is missing or falls outside its mandal, and its survey number could not be matched.</p> : null}
        <div className="mt-5 lg:hidden">{actions}</div></header>
      {p ? <section id="facts-s" aria-labelledby="facts" className="scroll-mt-32 border-t border-line py-8"><h2 id="facts" className="text-[1.7rem]">Facts</h2><dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">{p.facts.map((f) => <div key={f.label}><dt className="text-sm text-ink-2">{f.label}</dt><dd className="font-semibold break-words">{f.value}</dd></div>)}</dl><p className="mt-6 max-w-[68ch] text-sm text-ink-2">Source: <a className="underline" href={p.source.url} target="_blank" rel="noreferrer">{p.source.name}<ExternalLink size={12} className="ml-1 inline" aria-hidden /></a>, checked {monthOf(p.checked)}.</p></section> : null}
      {r.asking ? <AskingPrices a={r.asking} /> : null}{r.details ? <Living d={r.details} r={r} /> : null}
      <LegalRecord r={r} />
      {p?.layout ? <>
        <section id="plan-s" aria-labelledby="plan" className="scroll-mt-32 border-t border-line py-8"><h2 id="plan" className="text-[1.7rem]">How the site is laid out</h2><p className="mt-1 max-w-[68ch] text-ink-2">Traced from the builder&apos;s published master plan. Positions are close, not surveyed. Tap a tower.</p>
          <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_220px]"><div className="h-[min(70dvh,640px)] rounded-card bg-sunk p-2"><SitePlan layout={p.layout} name={p.name} selected={tower ?? undefined} onSelect={setTower} /></div><div>{b ? <div className="card pop p-5" key={b.id}><h3 className="text-2xl">{b.name}</h3><p>{b.kind === 'club' ? 'Clubhouse' : b.floors ? `${b.floors} floors, about ${Math.round(b.height)} m tall` : 'Floors not published'}</p></div> : null}<ul className="mt-4 grid grid-cols-2 gap-x-4 text-sm">{p.layout.buildings.map((x) => <li key={x.id}><button type="button" className={`min-h-11 w-full border-b border-line text-left ${x.id === tower ? 'font-semibold text-accent' : ''}`} aria-pressed={x.id === tower} onClick={() => setTower(x.id)}>{x.name}</button></li>)}</ul><p className="mt-4 text-sm text-ink-2">{blocks.length} {blocks.length === 1 ? 'tower' : 'towers'}{p.layout.pools.length ? ', with a pool' : ''} on the plan.</p></div></div></section>
        {!fly && spec ? <section id="three-d" aria-labelledby="threed" className="scroll-mt-24 border-t border-line py-8"><h2 id="threed" className="mb-5 text-[1.7rem]">Sun and shade in 3D</h2><SceneStage spec={spec} layout={p.layout} link={link} linkPath={`/project/${p.id}`} /></section> : null}</>
        : p ? <section className="border-t border-line py-8"><h2 className="text-[1.7rem]">How the site is laid out</h2><p className="mt-2 max-w-[64ch] text-ink-2">We have not found an official plan for this project that is clear enough to trace, so there is no layout or 3D model.</p></section> : null}
      </div><aside className="max-lg:hidden"><div className="card sticky top-[calc(var(--bar,0px)+72px)] my-8 p-6"><h2 className="text-xl">Interested in this project?</h2><p className="mt-1 text-sm text-ink-2">Ask KONU to check a record or arrange a site visit.</p><div className="mt-4">{actions}</div></div></aside></div>
      <EnquiryPanel open={ask} onClose={() => setAsk(false)} start="enquiry" subject={{ kind: 'project', id: r.id, name: r.name }} />
    </div>
  );
}
function SaveButton({ p }: { p: SavedProject }) { const on = useKept((k) => k.projects.some((x) => x.id === p.id)); return <button type="button" className="btn" aria-pressed={on} onClick={() => useKept.getState().toggleProject(p)}><Heart size={17} className={on ? 'text-brand' : ''} fill={on ? 'currentColor' : 'none'} aria-hidden />{on ? 'Saved' : 'Save'}</button>; }
