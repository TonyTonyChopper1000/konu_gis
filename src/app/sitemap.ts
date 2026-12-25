import type { MetadataRoute } from 'next';
import rera from '@data/rera.json';
import { areas, projects } from '@/lib/data-files';
import { siteUrl } from '@/lib/site';
/** Demo homes are left out: they are fictional. */
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: `${siteUrl}/search` }, { url: `${siteUrl}/parcels` }, { url: `${siteUrl}/sources`, lastModified: rera.fetched }, ...areas.filter((a) => a.kind === 'locality').map((a) => ({ url: `${siteUrl}/homes/${a.id}` })), ...projects.map((p) => ({ url: `${siteUrl}/project/${p.id}`, lastModified: p.checked })), ...rera.projects.filter((r) => !projects.some((p) => p.legal.rera === r.rera)).map((r) => ({ url: `${siteUrl}/project/${r.rera}`, lastModified: rera.fetched }))]; }
