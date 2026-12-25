// Photographs our own 3D scene to make the listing pictures. Start the app with STUDIO=1 first, then:
//   node scripts/render-stills.mjs [http://localhost:3000] [only-names-containing] [out-dir]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const [base = 'http://localhost:3000', only = '', out = 'public/renders'] = process.argv.slice(2);
const shots = JSON.parse(readFileSync(new URL('./stills.json', import.meta.url)));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: process.env.CHROMIUM });
const queue = Object.entries(shots).filter(([n]) => n.includes(only));
const work = async () => {
  for (let job; (job = queue.shift());) {
    const [name, params] = job; const { size = [1200, 800], ...query } = params;
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
    page.on('console', (m) => { if (m.type() === 'error') console.log(name, m.text().slice(0, 600)); }); page.on('pageerror', (e) => console.log(name, String(e).slice(0, 500)));
    const t = Date.now();
    await page.goto(`${base}/studio?${new URLSearchParams(query)}`);
    try { await page.waitForFunction('window.sceneReady', null, { timeout: 170_000 }); await page.waitForTimeout(300);
      const png = `${out}/${name}.png`; await page.locator('canvas').screenshot({ path: png, timeout: 120_000 });
      if (!process.env.PNG) { execFileSync('python3', ['-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=80,method=6)', png, `${out}/${name}.webp`]); writeFileSync(png, ''); execFileSync('rm', [png]); }
      console.log(name, `${((Date.now() - t) / 1000).toFixed(1)}s`);
    } catch (e) { console.log(name, 'FAILED', String(e).slice(0, 200)); }
    await page.close();
  }
};
await Promise.all([work(), work()]);
await browser.close();
