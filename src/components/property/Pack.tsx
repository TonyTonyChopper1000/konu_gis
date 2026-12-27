'use client';
import { ExternalLink } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { fullPrice, number, shortPrice } from '@/lib/format-inr';
import { FINDING, MAP_DATE, onRecord } from '@/lib/legal';
import { monthOf } from '@/lib/listing-text';
import { placeOf } from '@/lib/register';
import type { Project, ProjectRecord } from '@/lib/types';
import { Panel } from '../ui/bits';
import { range } from './Asking';
import { Film, shotsOf, Viewer } from './Gallery';

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-line py-6"><h3 className="mb-3 text-xl">{title}</h3>{children}</section>;
const Pairs = ({ rows }: { rows: [string, ReactNode][] }) => <dl className="grid gap-x-8 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k} className="border-b border-line py-2"><dt className="text-sm text-ink-2">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}</dl>;
/** Big first tile, a wide one now and then, and a last tile that fills its row on phones (2 across) and wider screens (4 across). */
function tile(i: number, n: number) {
  if (i === 0) return 'col-span-2 row-span-2'; const wide = (k: number) => k % 5 === 3 && k < n - 1; if (wide(i)) return 'col-span-2'; if (i < n - 1) return '';
  let used = 4; for (let k = 1; k < i; k++) used += wide(k) ? 2 : 1;
  return `${used % 2 ? '' : 'col-span-2'} ${['sm:col-span-4', 'sm:col-span-3', 'sm:col-span-2', 'sm:col-span-1'][used % 4]}`;
}
/** What Ask KONU opens: everything we hold on one project, together, with the question form one tap away. */
export function Pack({ r, p, open, onClose, onAsk }: { r: ProjectRecord; p: Project | null; open: boolean; onClose: () => void; onAsk: (kind: 'enquiry' | 'visit') => void }) {
  const foot = <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn btn-main max-sm:flex-1" onClick={() => onAsk('enquiry')}>Ask a question</button><button type="button" className="btn max-sm:flex-1" onClick={() => onAsk('visit')}>Ask for a visit</button></div>;
  return <Panel open={open} onClose={onClose} title={`Everything on ${r.name}`} side="centre" wide foot={foot}><Inside r={r} p={p} /></Panel>;
}
function Inside({ r, p }: { r: ProjectRecord; p: Project | null }) {
  const shots = useMemo(() => shotsOf(r, p), [r, p]), pics = shots.filter((s) => s.id !== 'video'), [at, setAt] = useState<number | null>(null), d = r.details, a = r.asking, rows = onRecord(r, MAP_DATE);
  const papers = [...r.sources, ...(a ? [a.source, ...a.also.map((x) => x.source)] : []), ...(d?.dates ? [d.dates.source] : [])].filter((s, i, all) => s.url.startsWith('http') && all.findIndex((x) => x.url === s.url) === i);
  return (
    <div data-testid="pack"><p>{[r.builder, placeOf(r)].filter(Boolean).join(', ')}.{r.status ? ` ${r.status}.` : ''}</p>{a ? <p className="mb-5 mt-1"><b className="display text-3xl">{range(a)}</b><span className="ml-2 text-sm text-ink-2">asking price on {a.source.name}, {monthOf(a.updated)}</span></p> : <p className="mb-5 mt-1 text-ink-2">We have not found a dependable price.</p>}
      {pics.length ? <ul className="grid grid-flow-dense auto-rows-[110px] grid-cols-2 gap-2 pb-6 sm:auto-rows-[130px] sm:grid-cols-4">{pics.map((s, i) => <li key={s.id} className={tile(i, pics.length)}><button type="button" className={`relative block h-full w-full overflow-hidden rounded-card bg-sunk ${s.plain ? 'p-2' : ''}`} onClick={() => setAt(shots.indexOf(s))} aria-label={`Open picture: ${s.title}`}><span className="block h-full w-full" aria-hidden>{s.pic(false)}</span></button></li>)}</ul> : null}
      {d?.video ? <Part title="Video"><div className="aspect-video max-w-[640px] overflow-hidden rounded-card"><Film id={d.video.id} title={d.video.title} /></div><p className="mt-2 text-[13px] text-ink-2">By {d.video.by}, on YouTube. Artist’s views, not photos.</p></Part> : null}
      {p ? <Part title="Facts"><Pairs rows={[...p.facts.map((f): [string, ReactNode] => [f.label, f.value]), ...(d?.clubhouse ? [['Clubhouse', d.clubhouse] as [string, ReactNode]] : []), ...(a?.possession ? [['Possession expected', `${monthOf(a.possession)}, says ${a.source.name}`] as [string, ReactNode]] : [])]} /></Part> : null}
      {a?.homes.length ? <Part title="Prices by home"><Pairs rows={a.homes.map((h) => [`${h.type}, ${number(h.sqft)} sq ft`, `${shortPrice(h.price)}${a.perSqft ? `, about ${fullPrice(a.perSqft)} per sq ft` : ''}`])} /></Part> : null}
      {d?.amenities.length ? <Part title="Amenities"><p className="max-w-[72ch]">{d.amenities.join(', ')}.</p></Part> : null}
      {d?.near ? <Part title="Nearest places"><Pairs rows={(['schools', 'hospitals', 'shops', 'stations'] as const).flatMap((k) => d.near![k].slice(0, 2).map(([n, km]): [string, ReactNode] => [n, `${km} km in a straight line`]))} /></Part> : null}
      {d?.progress ? <Part title={`Building progress, ${monthOf(d.progress.date)}`}><Pairs rows={d.progress.lines} /></Part> : null}
      {d?.dates ? <Part title="Dates given to RERA"><Pairs rows={d.dates.rows.map(([day, what]) => [what, day])} /><p className="mt-3 text-sm text-ink-2">Reported by {d.dates.source.name}. We have not seen the certificate.</p></Part> : null}
      {d?.specs ? <Part title="Materials"><Pairs rows={d.specs} /></Part> : null}
      <Part title="Legal record"><Pairs rows={rows.map((x) => [x.title, <>{x.value}<span className="block text-sm font-normal text-ink-2">{FINDING[x.finding]}</span></>])} /><p className="mt-3 text-sm text-ink-2">Deeds, encumbrance certificate and court search are not here. KONU has not obtained them yet.</p></Part>
      <Part title="Where this comes from"><ul className="grid gap-1">{papers.map((s) => <li key={s.url}><a className="link inline-flex min-h-9 items-center gap-1.5" href={s.url} target="_blank" rel="noreferrer">{s.name}<ExternalLink size={14} aria-hidden /></a></li>)}</ul></Part>
      {at !== null ? <Viewer shots={shots} start={at} name={r.name} onClose={() => setAt(null)} /> : null}</div>
  );
}
