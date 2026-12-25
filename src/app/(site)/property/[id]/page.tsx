import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { PropertyView } from '@/components/property/PropertyView';
import { PageHead } from '@/components/ui/PageHead';
import { areas } from '@/lib/data-files';
import { db } from '@/lib/db/client';
import { costConfig, getListings, similar } from '@/lib/db/search';
import { keyFacts, priceText } from '@/lib/listing-text';
import { siteUrl } from '@/lib/site';
import { stillUrl } from '@/lib/stills';

const one = cache(async (id: string) => (/^[A-Za-z0-9-]{1,40}$/.test(id) ? (await getListings(await db(), [id]))[0] : undefined));
export async function generateMetadata({ params }: PageProps<'/property/[id]'>): Promise<Metadata> {
  const l = await one((await params).id); if (!l) return { title: 'Home not found' };
  const description = `${priceText(l)}. ${[l.locality, ...keyFacts(l)].join(', ')}.${l.isDemo ? ' Demo data.' : ''}`;
  // Fictional homes must not reach search results as if they were for sale.
  return { title: l.title, description, alternates: { canonical: `/property/${l.id}` }, robots: l.isDemo ? { index: false, follow: true } : undefined, openGraph: { title: l.title, description, images: l.photos[0] ? [stillUrl(l.photos[0])] : [] } };
}
export default async function Page({ params, searchParams }: PageProps<'/property/[id]'>) {
  const l = await one((await params).id); if (!l) notFound(); const d = await db(), [near, cost, q] = await Promise.all([similar(d, l), costConfig(d), searchParams]);
  const data = { '@context': 'https://schema.org', '@type': 'RealEstateListing', name: l.title, description: l.description, url: `${siteUrl}/property/${l.id}`, datePosted: l.listedAt, image: l.photos.map((p) => siteUrl + stillUrl(p)), ...(l.isDemo ? {} : { offers: { '@type': 'Offer', price: l.price, priceCurrency: 'INR' } }), contentLocation: { '@type': 'Place', name: l.locality, geo: { '@type': 'GeoCoordinates', latitude: l.lat, longitude: l.lng } } };
  return <div className="[--bar:56px]"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} /><PageHead /><main><PropertyView l={l} near={near} cost={cost} area={areas.find((a) => a.id === l.areaId) ?? null} scene={typeof q.scene === 'string' ? q.scene : null} /></main></div>;
}
