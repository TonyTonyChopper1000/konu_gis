import type { MetadataRoute } from 'next';
import { areas, projects } from '@/lib/data-files';
import { siteUrl } from '@/lib/site';
/** Demo homes are left out: they are fictional. */
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: `${siteUrl}/search` }, { url: `${siteUrl}/parcels` }, ...areas.filter((a) => a.kind === 'locality').map((a) => ({ url: `${siteUrl}/homes/${a.id}` })), ...projects.map((p) => ({ url: `${siteUrl}/project/${p.id}`, lastModified: p.checked }))]; }
