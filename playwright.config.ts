import { defineConfig, devices } from '@playwright/test';

// Two servers from one build: the site as people get it, and one with the made-up homes from tests/fixtures.
const port = Number(process.env.PORT ?? 3100), site = `http://localhost:${port}`, homes = `http://localhost:${port + 1}`, file = 'test-results/fixtures/homes.json';
const laptop = { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, phone = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } };
export default defineConfig({
  testDir: 'tests/e2e', timeout: 60_000, expect: { timeout: 15_000 }, workers: 3, fullyParallel: true, reporter: 'list', outputDir: 'test-results/run',
  use: { launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  projects: [
    { name: 'site', testMatch: 'site.spec.ts', use: { ...laptop, baseURL: site }, grepInvert: /@phone/ },
    { name: 'site-phone', testMatch: 'site.spec.ts', use: { ...phone, baseURL: site }, grep: /@phone/ },
    { name: 'homes', testMatch: 'homes.spec.ts', use: { ...laptop, baseURL: homes }, grepInvert: /@phone/ },
    { name: 'homes-phone', testMatch: 'homes.spec.ts', use: { ...phone, baseURL: homes }, grep: /@phone/ },
  ],
  // The app must be built first: npm run build
  webServer: [
    { command: `npx next start -p ${port}`, url: `${site}/api/projects?id=my-home-bhooja`, timeout: 60_000, reuseExistingServer: false },
    { command: `npx tsx tests/fixtures/write.ts ${file} && npx next start -p ${port + 1}`, env: { TEST_HOMES: file, TEST_LAND: 'test-results/fixtures/land.csv' }, url: `${homes}/api/listings?ids=KN-00001`, timeout: 60_000, reuseExistingServer: false },
  ],
});
