import next from 'eslint-config-next';
import ts from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'public/**', 'src/parcels/**', 'next-env.d.ts', 'test-results/**', 'playwright-report/**'] },
  ...next, ...ts,
  // Pictures are pre-sized WebP files, so the image optimiser would only add a round trip. Full page loads are used on purpose where no search is mounted.
  { rules: { '@next/next/no-img-element': 'off', '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_' }], '@next/next/no-location-assign-relative-destination': 'off' } },
];
export default config;
