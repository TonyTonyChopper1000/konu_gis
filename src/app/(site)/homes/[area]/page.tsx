import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HomeCard } from '@/components/listing/HomeCard';
import { PageHead } from '@/components/ui/PageHead';
import { areas, projects } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { inArea } from '@/lib/db/search';
import { inRing } from '@/lib/geo';
import { DEFAULT_WEIGHTS } from '@/lib/search-params';

const one = (id: string) => areas.find((a) => a.id === id && a.kind === 'locality');
export async function generateMetadata({ params }: PageProps<'/homes/[area]'>): Promise<Metadata> { const a = one((await params).area); return a ? { title: `Homes in ${a.name}, Hyderabad`, description: `See homes, plots and real projects in ${a.name} on the map.`, alternates: { canonical: `/homes/${a.id}` } } : { title: 'Locality not found' }; }
export default async function Page({ params }: PageProps<'/homes/[area]'>) {
  const a = one((await params).area); if (!a) notFound(); const { total, items } = await inArea(await db(), a.id), real = projects.filter((p) => inRing([p.lng, p.lat], a.ring));
  return <><PageHead /><main className="mx-auto max-w-[1180px] px-4 pb-16 lg:px-8"><header className="flex flex-wrap items-end justify-between gap-4 py-8"><div><h1 className="text-4xl lg:text-5xl">Homes in {a.name}</h1><p className="mt-2">{total} {total === 1 ? 'home' : 'homes'} listed. Listings marked Demo data are fictional.</p></div><a className="btn btn-main" href={`/search?mode=buy&area=${a.id}`}>See {a.name} on the map</a></header>
    {real.length ? <section className="mb-9"><h2 className="text-2xl">Real projects here</h2><ul className="mt-3 flex flex-wrap gap-3">{real.map((p) => <li key={p.id}><a className="btn" href={`/project/${p.id}`}>{p.name}</a></li>)}</ul></section> : null}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((l, i) => <HomeCard key={l.id} l={l} weights={DEFAULT_WEIGHTS} eager={i < 3} />)}</div>
    <section className="mt-12 border-t border-line pt-8"><h2 className="text-2xl">Other localities</h2><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">{areas.filter((x) => x.kind === 'locality' && x.id !== a.id).map((x) => <li key={x.id}><a className="link inline-flex min-h-11 items-center" href={`/homes/${x.id}`}>{x.name}</a></li>)}</ul></section></main></>;
}
