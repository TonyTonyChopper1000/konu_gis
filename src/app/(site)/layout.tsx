import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import './globals.css';
import { Providers } from '@/components/ui/Providers';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl), title: { default: 'KONU: Hyderabad property on the map, with its records', template: '%s | KONU' },
  description: 'Search Hyderabad property projects on a map, with their RERA numbers, survey numbers and what the public records say.', icons: { icon: '/icon.svg' },
};
export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#0d1826' }], viewportFit: 'cover' };
// Sets the theme before the first paint, so a dark page never flashes white.
const early = `try{var t=(JSON.parse(localStorage.getItem('konu')||'{}').state||{}).theme||'system';document.documentElement.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t}catch(e){}`;
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: early }} /></head><body><Providers>{children}</Providers></body></html>;
}
