'use client';
import { ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Project, ProjectRecord } from '@/lib/types';
import { monthOf } from '@/lib/listing-text';
import { projectScene } from '@/lib/scene/spec';
import { readSceneLink, SceneStage } from '../scene/SceneStage';
import { SitePlan } from '../scene/SitePlan';
import { EnquiryPanel } from './Enquiry';
import { LegalRecord } from './LegalRecord';
import { placeOf } from '@/lib/register';

/** A real project: its legal record, public facts with their source, and the traced site plan when the builder published one. Never offered for sale. */
export function ProjectView({ r, p, scene, fly }: { r: ProjectRecord; p: Project | null; scene?: string | null; fly?: boolean }) {
  const spec = useMemo(() => (p ? projectScene(p) : null), [p]), link = useMemo(() => readSceneLink(scene ?? null), [scene]), [ask, setAsk] = useState(false), [tower, setTower] = useState<string | null>(null), b = p?.layout?.buildings.find((x) => x.id === tower), blocks = p?.layout?.buildings.filter((x) => x.kind !== 'club') ?? [];
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-16 lg:px-8" data-testid="project-page">
      {p && spec && fly ? <div className="fade pt-3"><SceneStage spec={spec} layout={p.layout} autoOpen link={link} linkPath={`/project/${p.id}`} tall /></div> : null}
      <header className="py-8"><h1 className="text-4xl lg:text-5xl">{r.name}</h1><p className="mt-2 text-lg">{[r.builder, placeOf(r)].filter(Boolean).join(', ')}.{r.status ? ` ${r.status}.` : ''}</p>
        <p className="mt-3 max-w-[64ch]">{p ? 'This is a real project, shown for information. KONU does not list it for sale, and no price is shown because the builder does not publish one here.' : 'This is a real project from TG RERA’s public register, shown for information. KONU does not list it for sale. The register does not give prices, photos or floor plans.'}</p>
        {r.note ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">{r.note}</p> : null}{r.position === 'none' ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">There is no pin for this project. The map point in its RERA filing is missing or falls outside its mandal, and its survey number could not be matched.</p> : null}
        <div className="mt-5 flex flex-wrap gap-3"><button type="button" className="btn btn-main" onClick={() => setAsk(true)}>Ask KONU about it</button>{r.lat !== null && r.lng !== null ? <a className="btn" href={`/search?at=${r.lat.toFixed(5)},${r.lng.toFixed(5)},15.80`}>Show on the map</a> : null}</div></header>
      {p ? <section aria-labelledby="facts" className="border-t border-line py-8"><h2 id="facts" className="text-[1.7rem]">Facts</h2><dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-3">{p.facts.map((f) => <div key={f.label}><dt className="text-sm text-ink-2">{f.label}</dt><dd className="font-semibold break-words">{f.value}</dd></div>)}</dl><p className="mt-6 max-w-[68ch] text-sm text-ink-2">Source: <a className="underline" href={p.source.url} target="_blank" rel="noreferrer">{p.source.name}<ExternalLink size={12} className="ml-1 inline" aria-hidden /></a>, checked {monthOf(p.checked)}.</p></section> : null}
      <LegalRecord r={r} />
      {p?.layout ? <>
        <section aria-labelledby="plan" className="border-t border-line py-8"><h2 id="plan" className="text-[1.7rem]">How the site is laid out</h2><p className="mt-1 max-w-[68ch] text-ink-2">Traced from the builder&apos;s published master plan. Positions are close, not surveyed. Tap a tower.</p>
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]"><div className="h-[min(70dvh,640px)] rounded-card bg-sunk p-2"><SitePlan layout={p.layout} name={p.name} selected={tower ?? undefined} onSelect={setTower} /></div><div>{b ? <div className="card pop p-5" key={b.id}><h3 className="text-2xl">{b.name}</h3><p>{b.kind === 'club' ? 'Clubhouse' : b.floors ? `${b.floors} floors, about ${Math.round(b.height)} m tall` : 'Floors not published'}</p></div> : null}<ul className="mt-4 grid grid-cols-2 gap-x-4 text-sm">{p.layout.buildings.map((x) => <li key={x.id}><button type="button" className={`min-h-11 w-full border-b border-line text-left ${x.id === tower ? 'font-semibold text-accent' : ''}`} aria-pressed={x.id === tower} onClick={() => setTower(x.id)}>{x.name}</button></li>)}</ul><p className="mt-4 text-sm text-ink-2">{blocks.length} {blocks.length === 1 ? 'tower' : 'towers'}{p.layout.pools.length ? ', with a pool' : ''} on the plan.</p></div></div></section>
        {!fly && spec ? <section id="three-d" aria-labelledby="threed" className="scroll-mt-24 border-t border-line py-8"><h2 id="threed" className="mb-5 text-[1.7rem]">Sun and shade in 3D</h2><SceneStage spec={spec} layout={p.layout} link={link} linkPath={`/project/${p.id}`} /></section> : null}</>
        : p ? <section className="border-t border-line py-8"><h2 className="text-[1.7rem]">How the site is laid out</h2><p className="mt-2 max-w-[64ch] text-ink-2">We have not found an official plan for this project that is clear enough to trace, so there is no layout or 3D model.</p></section> : null}
      <EnquiryPanel open={ask} onClose={() => setAsk(false)} start="enquiry" subject={{ kind: 'project', id: r.id, name: r.name }} />
    </div>
  );
}
