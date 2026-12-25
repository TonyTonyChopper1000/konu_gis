import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 3100), base = process.env.BASE_URL ?? `http://localhost:${port}`;
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, expect: { timeout: 15_000 }, workers: 3, fullyParallel: true, reporter: 'list',
  use: { baseURL: base, launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  projects: [{ name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ }, { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }, grep: /@phone/ }],
  // The app must be built first: npm run build
  webServer: process.env.BASE_URL ? undefined : { command: `npx next start -p ${port}`, url: `${base}/api/listings?ids=KN-00001`, timeout: 60_000, reuseExistingServer: false },
});
