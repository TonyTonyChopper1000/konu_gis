// Usage: node scripts/measure.mjs vitals|pan|scene <base url>. Prints numbers measured in headless Chromium on this machine.
import { chromium } from 'playwright';
const [, , what, base = 'http://localhost:3100'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
if (what === 'vitals') for (const url of ['/search', '/property/KN-00001', '/homes/kokapet']) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), s = await c.newCDPSession(p); let bytes = 0, js = 0; const kinds = new Map();
  await s.send('Network.enable'); s.on('Network.responseReceived', (e) => kinds.set(e.requestId, e.type)); s.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; if (kinds.get(e.requestId) === 'Script') js += e.encodedDataLength; });
  await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (9e6 / 8), uploadThroughput: (1.5e6 / 8) }); await s.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await p.addInitScript(() => { window.v = { lcp: 0, cls: 0, inp: 0, el: '' }; new PerformanceObserver((l) => { for (const e of l.getEntries()) { v.lcp = e.startTime; v.el = e.element?.tagName; } }).observe({ type: 'largest-contentful-paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) v.inp = Math.max(v.inp, e.duration); }).observe({ type: 'event', durationThreshold: 16, buffered: true }); });
  await p.goto(base + url); await p.waitForTimeout(7000); const v0 = await p.evaluate(() => ({ ...v })); await p.locator(url === '/search' ? '[data-grip]' : 'button:visible').first().click(); await p.waitForTimeout(900);
  const v1 = await p.evaluate(() => v); console.log(url, `LCP ${Math.round(v0.lcp)} ms (${v0.el}), CLS ${v1.cls.toFixed(3)}, tap to paint ${v1.inp} ms, JavaScript ${Math.round(js / 1024)} KB, all ${Math.round(bytes / 1024)} KB`); await c.close();
}
if (what === 'pan') {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(`${base}/search`); await p.waitForSelector('.pill,.cluster', { timeout: 40000 }); await p.waitForTimeout(3500); const m = await p.getByTestId('map').boundingBox();
  await p.evaluate(() => { window.f = []; window.long = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) long += e.duration - 50; }).observe({ type: 'longtask' }); let t = performance.now(); const s = (n) => { f.push(n - t); t = n; requestAnimationFrame(s); }; requestAnimationFrame(s); });
  const at0 = p.url(); await p.mouse.move(m.x + 400, m.y + 400); await p.mouse.down(); await p.evaluate(() => { f.length = 0; long = 0; }); for (let i = 0; i < 90; i++) { await p.mouse.move(m.x + 400 + Math.sin(i / 12) * 220, m.y + 400 + Math.cos(i / 9) * 130); await p.waitForTimeout(12); } await p.mouse.up();
  const r = await p.evaluate(() => { const a = f.slice(2).sort((x, y) => x - y); return { fps: 1000 / (a.reduce((x, y) => x + y, 0) / a.length), p95: a[Math.floor(a.length * 0.95)], long, dom: document.querySelectorAll('.pin').length }; }); await p.waitForTimeout(900); if (p.url() === at0) throw new Error('The map did not move, so this number means nothing.'); console.log(`pan: ${r.fps.toFixed(1)} frames a second, 95th percentile frame ${r.p95.toFixed(0)} ms, blocked ${Math.round(r.long)} ms, ${r.dom} map buttons`);
}
if (what === 'scene') for (const url of ['/property/KN-00001', '/project/my-home-vyoma']) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(base + url); const s = p.getByTestId('scene').first(); await s.scrollIntoViewIfNeeded(); await s.getByRole('button', { name: /in 3D/ }).first().click(); await p.waitForFunction(() => window.konuScene, null, { timeout: 60000 });
  for (const q of ['High', 'Medium', 'Low']) { await s.getByRole('button', { name: '3D quality' }).click(); await p.getByRole('button', { name: new RegExp(`^${q}`, 'i') }).click(); await p.evaluate(() => { window.konuScene = undefined; }); await p.waitForTimeout(1500); await p.waitForFunction(() => window.konuScene, null, { timeout: 60000 }); console.log(url, q, JSON.stringify(await p.evaluate(() => window.konuScene))); }
  await p.close();
}
await b.close();
