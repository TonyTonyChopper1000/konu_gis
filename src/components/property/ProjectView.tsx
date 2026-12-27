'use client';
import { Heart } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Project, ProjectRecord } from '@/lib/types';
import { monthOf } from '@/lib/listing-text';
import { projectScene } from '@/lib/scene/spec';
import { readSceneLink, SceneStage } from '../scene/SceneStage';
import { SitePlan } from '../scene/SitePlan';
import { EnquiryPanel } from './Enquiry';
import { Gallery } from './Gallery';
import { Pack } from './Pack';
import { useKept, type SavedProject } from '@/lib/store';
import { AskingPrices, Building, FullCost, Living, range } from './Asking';
import { fullPrice } from '@/lib/format-inr';
import { LegalRecord } from './LegalRecord';
import { placeOf } from '@/lib/register';

/** A real project: its legal record, public facts with their source, and the traced site plan when the builder published one. Never offered for sale. */
export function ProjectView({ r, p, scene }: { r: ProjectRecord; p: Project | null; scene?: string | null }) {
  const spec = useMemo(() => (p ? projectScene(p) : null), [p]), link = useMemo(() => readSceneLink(scene ?? null), [scene]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const [ask, setAsk] = useState<'pack' | 'enquiry' | 'visit' | null>(null), [tower, setTower] = useState<string | null>(null), b = p?.layout?.buildings.find((x) => x.id === tower), blocks = p?.layout?.buildings.filter((x) => x.kind !== 'club') ?? [];
  const sections = [['overview', 'Overview'], ...(p ? [['facts-s', 'Facts']] : []), ...(r.asking ? [['price-s', 'Prices'], ['cost-s', 'Full cost']] : []), ...(r.details?.amenities.length ? [['amenities-s', 'Amenities']] : []), ...(r.details?.travel.length ? [['nearby-s', 'Nearby']] : []), ...(r.details?.specs ? [['build-s', 'Building']] : []), ['legal', 'Legal record'], ['deeds', 'Deed history'], ['checks', 'Checks'], ...(p?.layout ? [['plan-s', 'Site plan']] : []), ...(spec ? [['three-d', '3D view']] : [])] as [string, string][];
  const here = useHere(sections.map(([id]) => id).join());
  const actions = <div className="grid grid-cols-2 gap-2 lg:grid-cols-1"><button type="button" className="btn btn-main max-lg:hidden" onClick={() => setAsk('pack')}>Ask KONU about it</button><SaveButton p={{ id: r.id, name: r.name, place: placeOf(r) }} />{r.lat !== null && r.lng !== null ? <a className="btn" href={`/search?at=${r.lat.toFixed(5)},${r.lng.toFixed(5)},15.80`}>Show on the map</a> : null}</div>;
  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-32 lg:px-8 lg:pb-16" data-testid="project-page">
      <Gallery r={r} p={p} />
      <nav aria-label="Sections" className="scroll-x sticky top-[var(--bar,0px)] z-20 -mx-4 mt-2 flex gap-1 border-b border-line bg-page px-4 lg:mx-0 lg:px-0">{sections.map(([id, t]) => <button key={id} type="button" data-section={id} aria-current={here === id ? 'location' : undefined} className={`min-h-12 flex-none whitespace-nowrap border-b-[3px] px-3 font-semibold hover:border-accent hover:text-accent ${here === id ? 'border-accent text-accent' : 'border-transparent text-ink-2'}`} onClick={() => go(id)}>{t}</button>)}</nav>
      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_320px]"><div>
      <header id="overview" className="scroll-mt-32 py-8"><h1 className="text-4xl lg:text-5xl">{r.name}</h1><p className="mt-2 text-lg">{[r.builder, placeOf(r)].filter(Boolean).join(', ')}.{r.status ? ` ${r.status}.` : ''}</p>
        <div className="mt-4" data-testid="price">{r.asking ? <><p className="display text-3xl font-bold">{range(r.asking)}</p><p className="text-sm text-ink-2">Asking price, {monthOf(r.asking.updated)}{r.asking.perSqft ? `, about ${fullPrice(r.asking.perSqft)} per sq ft` : ''}</p></> : <p className="text-ink-2">We have not found a dependable price for this project.</p>}</div>
        <p className="mt-3 max-w-[64ch]">{p ? 'This is a real project, shown for information. KONU does not list it for sale.' : 'This is a real project from TG RERA’s public register, shown for information. KONU does not list it for sale. The register does not give prices, photos or floor plans.'}</p>
        {r.note ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">{r.note}</p> : null}{r.position === 'none' ? <p className="mt-3 max-w-[64ch] rounded-card bg-sunk p-4">There is no pin for this project. The map point in its RERA filing is missing or falls outside its mandal, and its survey number could not be matched.</p> : null}
        <div className="mt-5 lg:hidden">{actions}</div></header>
      {p ? <section id="facts-s" aria-labelledby="facts" className="scroll-mt-32 border-t border-line py-8"><h2 id="facts" className="text-[1.7rem]">Facts</h2><dl className="card mt-5 grid grid-cols-2 gap-x-8 gap-y-5 p-5 sm:grid-cols-3 sm:p-6">{[...p.facts, ...(r.details?.clubhouse ? [{ label: 'Clubhouse', value: r.details.clubhouse }] : []), ...(r.details?.largest ? [{ label: 'Largest home', value: r.details.largest }] : [])].map((f) => <div key={f.label}><dt className="text-sm text-ink-2">{f.label}</dt><dd className={`break-words font-semibold ${f.value.length < 12 ? 'display text-xl' : ''}`}>{f.value}</dd></div>)}</dl><p className="mt-4 max-w-[68ch] text-sm text-ink-2">Builder’s figures, checked {monthOf(p.checked)}.</p></section> : null}
      {r.asking ? <><AskingPrices a={r.asking} /><FullCost a={r.asking} building={r.status !== 'Completed'} /></> : null}{r.details ? <><Living d={r.details} /><Building d={r.details} /></> : null}
      <LegalRecord r={r} onAsk={() => setAsk('enquiry')} />
      {p?.layout ? <>
        <section id="plan-s" aria-labelledby="plan" className="scroll-mt-32 border-t border-line py-8"><h2 id="plan" className="text-[1.7rem]">How the site is laid out</h2><p className="mt-1 max-w-[68ch] text-ink-2">Traced from the builder&apos;s published master plan. Positions are close, not surveyed. Tap a tower.</p>
          <div className="mt-5 grid gap-6 xl:grid-cols-[minmax(0,1fr)_220px]"><div className="aspect-[4/3] self-start rounded-card bg-sunk p-2"><SitePlan layout={p.layout} name={p.name} selected={tower ?? undefined} onSelect={setTower} /></div><div>{b ? <div className="card pop p-5" key={b.id}><h3 className="text-2xl">{b.name}</h3><p>{b.kind === 'club' ? 'Clubhouse' : b.floors ? `${b.floors} floors, about ${Math.round(b.height)} m tall` : 'Floors not published'}</p></div> : null}<ul className="mt-4 grid grid-cols-2 gap-x-4 text-sm">{p.layout.buildings.map((x) => <li key={x.id}><button type="button" className={`min-h-11 w-full border-b border-line text-left ${x.id === tower ? 'font-semibold text-accent' : ''}`} aria-pressed={x.id === tower} onClick={() => setTower(x.id)}>{x.name}</button></li>)}</ul><p className="mt-4 text-sm text-ink-2">{blocks.length} {blocks.length === 1 ? 'tower' : 'towers'}{p.layout.pools.length ? ', with a pool' : ''} on the plan.</p></div></div></section>
        {spec ? <section id="three-d" aria-labelledby="threed" className="scroll-mt-32 border-t border-line py-8"><h2 id="threed" className="text-[1.7rem]">3D view</h2><p className="mb-5 mt-1 max-w-[68ch] text-ink-2">Move around the towers and see where the sun falls through the day.</p><SceneStage spec={spec} layout={p.layout} link={link} linkPath={`/project/${p.id}`} /></section> : null}</>
        : p ? <section className="border-t border-line py-8"><h2 className="text-[1.7rem]">How the site is laid out</h2><p className="mt-2 max-w-[64ch] text-ink-2">We have not found an official plan for this project that is clear enough to trace, so there is no layout here.</p></section> : null}
      </div><aside className="max-lg:hidden"><div className="card sticky top-[calc(var(--bar,0px)+72px)] my-8 p-6"><h2 className="text-xl">Interested in this project?</h2><p className="mt-1 text-sm text-ink-2">See every picture, price and record together, then ask a question or arrange a visit.</p><div className="mt-4">{actions}</div></div></aside></div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-line bg-card px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 lg:hidden" data-testid="ask-bar"><p className="min-w-0 flex-1 leading-tight">{r.asking ? <><b className="display block truncate text-lg">{range(r.asking)}</b><span className="text-[13px] text-ink-2">Asking price</span></> : <b className="block truncate">{r.name}</b>}</p><button type="button" className="btn btn-main flex-none" onClick={() => setAsk('pack')}>Ask KONU about it</button></div>
      <Pack r={r} p={p} open={ask === 'pack'} onClose={() => setAsk((now) => (now === 'pack' ? null : now))} onAsk={setAsk} on3d={spec ? () => { setAsk(null); setTimeout(() => go('three-d'), 60); } : undefined} />
      <EnquiryPanel open={ask === 'enquiry' || ask === 'visit'} onClose={() => setAsk(null)} start={ask === 'visit' ? 'visit' : 'enquiry'} subject={{ kind: 'project', id: r.id, name: r.name }} />
    </div>
  );
}
/** The section being read, so the menu can mark it and keep it in view. */
function useHere(ids: string) {
  const [here, setHere] = useState('overview');
  useEffect(() => {
    let f = 0; const look = () => { f = 0; const list = ids.split(',').filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 180); setHere((innerHeight + scrollY > document.documentElement.scrollHeight - 4 ? ids.split(',').at(-1) : list.at(-1)) ?? 'overview'); };
    const on = () => { f ||= requestAnimationFrame(look); }; on(); addEventListener('scroll', on, { passive: true }); return () => { removeEventListener('scroll', on); cancelAnimationFrame(f); };
  }, [ids]);
  useEffect(() => { const b = document.querySelector<HTMLElement>(`[data-section="${here}"]`), n = b?.parentElement; if (b && n) n.scrollLeft = b.offsetLeft - n.offsetLeft - 16; }, [here]);
  return here;
}
function SaveButton({ p }: { p: SavedProject }) { const on = useKept((k) => k.projects.some((x) => x.id === p.id)); return <button type="button" className="btn" aria-pressed={on} onClick={() => useKept.getState().toggleProject(p)}><Heart size={17} className={on ? 'text-brand' : ''} fill={on ? 'currentColor' : 'none'} aria-hidden />{on ? 'Saved' : 'Save'}</button>; }
