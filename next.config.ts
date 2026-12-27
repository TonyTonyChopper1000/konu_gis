import type { NextConfig } from 'next';

const config: NextConfig = {
  // The embedded database (used when DATABASE_URL is not set) ships WebAssembly that must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite', '@electric-sql/pglite-postgis'],
  outputFileTracingIncludes: { '/**': ['./supabase/migrations/*.sql', './data/*.json', './node_modules/@electric-sql/**/*'] },
  outputFileTracingExcludes: { '/**': ['./public/data/**'] },
  // The bare scene used to photograph listing pictures is only built on request: STUDIO=1 npm run build
  pageExtensions: process.env.STUDIO ? ['studio.tsx', 'tsx', 'ts'] : ['tsx', 'ts'],
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  async redirects() { return [{ source: '/', destination: '/search', permanent: false }, { source: '/parcels', destination: '/search', permanent: true }]; },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      ],
    }];
  },
};
export default config;
