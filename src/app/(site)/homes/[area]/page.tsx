import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HomeCard } from '@/components/listing/HomeCard';
import { PageHead } from '@/components/ui/PageHead';
import { areas } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { findProjects } from '@/lib/db/projects';
import { inArea } from '@/lib/db/search';
import { boundsOf } from '@/lib/geo';
import { DEFAULT_WEIGHTS } from '@/lib/search-params';

const one = (id: string) => areas.find((a) => a.id === id && a.kind === 'locality');
export async function generateMetadata({ params }: PageProps<'/homes/[area]'>): Promise<Metadata> { const a = one((await params).area); return a ? { title: `Property projects in ${a.name}, Hyderabad`, description: `Projects in ${a.name} with their RERA numbers, survey numbers and builders, from public records.`, alternates: { canonical: `/homes/${a.id}` } } : { title: 'Locality not found' }; }
export default async function Page({ params }: PageProps<'/homes/[area]'>) {
  const a = one((await params).area); if (!a) notFound(); const d = await db(), [homes, found] = await Promise.all([inArea(d, a.id), findProjects(d, { bounds: boundsOf(a.ring), find: '', has: [], area: a.id, draw: null, page: 0 })]);
  return <><PageHead /><main className="mx-auto max-w-[1180px] px-4 pb-16 lg:px-8"><header className="flex flex-wrap items-end justify-between gap-4 py-8"><div><h1 className="text-4xl lg:text-5xl">Projects in {a.name}</h1><p className="mt-2 max-w-[62ch]">{found.total ? `${found.total} ${found.total === 1 ? 'project' : 'projects'} with a dependable map position, from TG RERA and builders. For information, not for sale.` : 'No project in our records has a dependable map position here. Search by name or RERA number to check the rest.'}</p></div><a className="btn btn-main" href={`/search?area=${a.id}`}>See {a.name} on the map</a></header>
    {found.total ? <ul className="grid gap-x-10 border-t border-line sm:grid-cols-2 lg:grid-cols-3" data-testid="projects">{found.items.map((p) => <li key={p.id} className="relative border-b border-line py-4"><a href={`/project/${p.id}`} className="block text-lg font-semibold leading-snug after:absolute after:inset-0">{p.name}</a><p className="text-sm text-ink-2">{[p.builder, p.place].filter(Boolean).join(', ')}</p><p className="mt-1.5 text-sm">{p.rera ? `RERA ${p.rera}` : 'RERA number not published'}</p>{p.survey ? <p className="truncate text-sm">Survey {p.survey}</p> : null}</li>)}</ul> : null}
    {found.total > found.items.length ? <p className="mt-5"><a className="link inline-flex min-h-11 items-center" href={`/search?area=${a.id}`}>See all {found.total} on the map</a></p> : null}
    {homes.total ? <section className="mt-12"><h2 className="mb-4 text-2xl">{homes.total} {homes.total === 1 ? 'home' : 'homes'} for sale or rent</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{homes.items.map((l) => <HomeCard key={l.id} l={l} weights={DEFAULT_WEIGHTS} />)}</div></section> : null}
    <section className="mt-12 border-t border-line pt-8"><h2 className="text-2xl">Other localities</h2><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">{areas.filter((x) => x.kind === 'locality' && x.id !== a.id).map((x) => <li key={x.id}><a className="link inline-flex min-h-11 items-center" href={`/homes/${x.id}`}>{x.name}</a></li>)}</ul></section></main></>;
}
