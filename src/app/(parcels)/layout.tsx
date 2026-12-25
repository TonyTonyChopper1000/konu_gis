import type { Metadata, Viewport } from 'next';
import 'maplibre-gl/dist/maplibre-gl.css';
import '@/parcels/styles.css';

export const metadata: Metadata = { title: 'Survey Parcel Explorer · Telangana', description: 'Find and view survey parcels across Telangana by district, mandal, village and survey number.', icons: { icon: '/favicon.svg' } };
export const viewport: Viewport = { themeColor: '#0e7c6b' };
/** The original survey explorer, unchanged. It has its own root layout because its styles are global. */
export default function ParcelsLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><div id="root">{children}</div></body></html>; }
