import type { Metadata } from 'next';
import { SearchApp } from '@/components/search/SearchApp';
import { apiQuery, startFrame } from '@/lib/frame';
import { areas, projects } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { costConfig, search } from '@/lib/db/search';
import { parseApiQuery, parseSearch, searchToQuery } from '@/lib/search-params';

export const metadata: Metadata = { title: { absolute: 'KONU: find a home on the map in Hyderabad' }, alternates: { canonical: '/search' } };
export default async function Page({ searchParams }: PageProps<'/search'>) {
  const given = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))), state = parseSearch(given), d = await db();
  const [first, cost] = await Promise.all([search(d, parseApiQuery(new URLSearchParams(apiQuery(state, startFrame(state, areas))))!), costConfig(d)]);
  return <SearchApp query={searchToQuery(state)} first={first} areas={areas} projects={projects} cost={cost} />;
}
