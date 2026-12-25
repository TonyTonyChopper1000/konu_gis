import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectView } from '@/components/property/ProjectView';
import { PageHead } from '@/components/ui/PageHead';
import { projects } from '@/lib/data-files';
import { siteUrl } from '@/lib/site';

const one = (id: string) => projects.find((p) => p.id === id);
export async function generateMetadata({ params }: PageProps<'/project/[id]'>): Promise<Metadata> { const p = one((await params).id); return p ? { title: `${p.name}, ${p.locality}: site plan and facts`, description: `${p.builder}. ${p.facts.slice(0, 4).map((f) => `${f.label}: ${f.value}`).join('. ')}. For information only.`, alternates: { canonical: `/project/${p.id}` } } : { title: 'Project not found' }; }
export default async function Page({ params, searchParams }: PageProps<'/project/[id]'>) {
  const p = one((await params).id); if (!p) notFound(); const q = await searchParams;
  const data = { '@context': 'https://schema.org', '@type': 'ApartmentComplex', name: p.name, url: `${siteUrl}/project/${p.id}`, address: { '@type': 'PostalAddress', addressLocality: p.locality, addressRegion: 'Telangana', addressCountry: 'IN' }, geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lng } };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} /><PageHead /><main><ProjectView p={p} scene={typeof q.scene === 'string' ? q.scene : null} /></main></>;
}
