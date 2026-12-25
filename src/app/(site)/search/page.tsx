import type { Metadata } from 'next';
import { SearchApp } from '@/components/search/SearchApp';
import { apiQuery, startFrame } from '@/lib/frame';
import { areas, projects } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { costConfig, search } from '@/lib/db/search';
import { findProjects } from '@/lib/db/projects';
import { parseApiQuery, parseSearch, searchToQuery } from '@/lib/search-params';

export const metadata: Metadata = { title: { absolute: 'KONU: Hyderabad property on the map, with its records' }, alternates: { canonical: '/search' } };
export default async function Page({ searchParams }: PageProps<'/search'>) {
  const given = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : []))), state = parseSearch(given), d = await db();
  const q = parseApiQuery(new URLSearchParams(apiQuery(state, startFrame(state, areas))))!, real = state.show === 'projects';
  const [first, firstProjects, cost] = await Promise.all([real ? null : search(d, q), real ? findProjects(d, q) : null, costConfig(d)]);
  return <SearchApp query={searchToQuery(state)} first={first} firstProjects={firstProjects} areas={areas} projects={projects} cost={cost} />;
}
