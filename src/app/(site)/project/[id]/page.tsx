import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ProjectView } from '@/components/property/ProjectView';
import { PageHead } from '@/components/ui/PageHead';
import { projects } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { getRecord } from '@/lib/db/projects';
import { placeOf } from '@/lib/register';
import { siteUrl } from '@/lib/site';
import type { ProjectRecord, SourceRef } from '@/lib/types';

/** Where prices and dates were read is kept in our data files. It is not sent to the browser. */
function plain(r: ProjectRecord): ProjectRecord {
  const hide = <T extends { source: SourceRef }>(x: T): T => ({ ...x, source: { ...x.source, name: '', url: '' } });
  return { ...r, asking: r.asking && { ...hide(r.asking), also: r.asking.also.map(hide) }, details: r.details?.dates ? { ...r.details, dates: hide(r.details.dates) } : r.details };
}
const one = cache(async (id: string) => (/^[A-Za-z0-9-]{1,60}$/.test(id) ? getRecord(await db(), id) : null));
export async function generateMetadata({ params }: PageProps<'/project/[id]'>): Promise<Metadata> {
  const r = await one((await params).id); if (!r) return { title: 'Project not found' };
  return { title: `${r.name}, ${placeOf(r)}: legal record and facts`, description: [r.builder ?? 'Registered with TG RERA', r.rera && `RERA ${r.rera.number}`, r.survey && `Survey ${r.survey.text}`].filter(Boolean).join('. ').slice(0, 200) + '. For information only.', alternates: { canonical: `/project/${r.id}` } };
}
export default async function Page({ params, searchParams }: PageProps<'/project/[id]'>) {
  const r = await one((await params).id); if (!r) notFound(); const q = await searchParams;
  const data = { '@context': 'https://schema.org', '@type': 'ApartmentComplex', name: r.name, url: `${siteUrl}/project/${r.id}`, address: { '@type': 'PostalAddress', addressLocality: r.locality ?? r.village ?? r.mandal, addressRegion: 'Telangana', addressCountry: 'IN' }, ...(r.lat !== null ? { geo: { '@type': 'GeoCoordinates', latitude: r.lat, longitude: r.lng } } : {}) };
  return <>{r.builder ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} /> : null}<PageHead /><main className="[--bar:56px]"><ProjectView r={plain(r)} p={projects.find((p) => p.id === r.id) ?? null} scene={typeof q.scene === 'string' ? q.scene : null} /></main></>;
}
