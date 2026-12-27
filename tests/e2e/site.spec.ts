import { expect, test } from '@playwright/test';

/* The site as people get it: real projects only. */
test('the site opens on real projects and holds no made-up homes', async ({ page, request }) => {
  await page.goto('/search'); await expect(page.getByTestId('count')).toContainText(/\d+ projects in this area/); await expect(page.getByTestId('projects').getByRole('link', { name: 'My Home Bhooja' })).toBeVisible();
  for (const name of ['Buy', 'Rent']) await expect(page.getByRole('radio', { name })).toHaveCount(0); for (const name of ['Ask']) await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(page.locator('article')).toHaveCount(0); expect((await request.get('/property/KN-00001')).status()).toBe(404); expect((await (await request.get('/api/search?mode=buy&bounds=77,16,80,19&zoom=10')).json()).total).toBe(0);
  for (const u of ['/search', '/homes/kokapet', '/sources', '/project/my-home-bhooja', '/sitemap.xml']) { const t = await (await request.get(u)).text(); expect(t, u).not.toMatch(/demo data|made up|fictional|KN-0/i); }
});
test('an old link to homes leads to the projects in the same place', async ({ page }) => {
  await page.goto('/search?mode=buy&bhk=3&area=kokapet'); await expect(page).toHaveURL(/\/search\?area=kokapet/); await expect(page).not.toHaveURL(/mode=|bhk=/); await expect(page.getByTestId('boundary')).toHaveText('Inside Kokapet'); await expect(page.getByTestId('projects').getByRole('listitem').first()).toBeVisible();
});
test('a locality page lists its projects with their RERA numbers', async ({ page }) => {
  await page.goto('/homes/kokapet'); await expect(page.getByRole('heading', { name: 'Projects in Kokapet' })).toBeVisible(); await expect(page.getByTestId('projects')).toContainText('RERA P0'); await page.getByTestId('projects').getByRole('link').first().click(); await expect(page.getByTestId('project-page')).toBeVisible();
});
test('words that match nothing still give an answer', async ({ page }) => {
  await page.goto('/search'); const box = page.getByRole('combobox', { name: /Search a place/ }); await box.fill('zzqqxx tower one'); await expect(page.getByRole('option', { name: /Look for/ })).toBeVisible(); await box.press('Enter'); await expect(page.getByTestId('empty')).toContainText('Nothing in the register matches');
});
test('phone: the list opens from the sheet and nothing runs off the side @phone', async ({ page }) => {
  await page.goto('/search'); await expect(page.getByTestId('count')).toContainText('projects'); const grip = page.locator('[data-grip]'); await grip.focus(); await page.keyboard.press('ArrowUp'); await expect(page.locator('[data-stop]')).toHaveAttribute('data-stop', 'half'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId('projects').getByRole('link').first().click(); await expect(page.getByTestId('overlay').getByTestId('legal')).toBeVisible();
});
test('a survey pointer opens its record', async ({ page }) => {
  await page.goto('/search?at=17.4085,78.3262,15.90'); await expect(page.getByText('Tap a survey number for its record')).toBeVisible({ timeout: 40_000 }); const m = (await page.getByTestId('map').boundingBox())!; await page.waitForTimeout(800); await page.mouse.click(m.x + m.width * 0.5, m.y + m.height * 0.62);
  const p = page.getByTestId('parcel'); await expect(p).toBeVisible(); await expect(p).toContainText('Survey number'); await expect(p).toContainText('Coming soon'); await expect(page.getByTestId('parcel-deeds')).toHaveText('None loaded');
});
test('a RERA number finds its project, even one without a pin', async ({ page }) => {
  await page.goto('/search'); const box = page.getByRole('combobox', { name: /Search a place/ }); await box.fill('P02400002188'); await page.getByRole('option', { name: /14TH Residency/i }).click(); await expect(page).toHaveURL(/\/project\/P02400002188/); await expect(page.getByTestId('legal')).toContainText('P02400002188'); await expect(page.getByText('There is no pin for this project')).toBeVisible();
  await page.goBack(); await expect(page.getByTestId('overlay')).toHaveCount(0); await box.fill('kokapet'); await page.getByRole('option', { name: /See all \d+ projects/ }).click(); await expect(page).toHaveURL(/find=kokapet/); await expect(page.getByTestId('count')).toContainText('found');
});
test('a register dot opens its card and then its legal record', async ({ page }) => {
  await page.goto('/search?find=P02400009227'); await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 }); await page.getByRole('button', { name: /^Show Godrej Madison Avenue/ }).click(); const card = page.getByTestId('record'); await expect(card).toContainText('P02400009227'); await card.getByRole('button', { name: 'Open the legal record' }).click(); await expect(page.getByTestId('overlay').getByTestId('legal')).toContainText('1 parcel found in Kokapet');
});
test('a real project shows its plan, facts and source, and whose price it is', async ({ page }) => {
  await page.goto('/project/my-home-vyoma'); await expect(page.getByRole('button', { name: /^Tower 5,/ })).toBeVisible(); await page.getByRole('button', { name: /^Tower 5,/ }).press('Enter'); await expect(page.getByRole('heading', { name: 'Tower 5' })).toBeVisible(); await expect(page.getByTestId('price')).toContainText('₹2.97 Cr to ₹4.78 Cr'); await expect(page.getByTestId('price')).toContainText('Asking price, Sept 2026'); await expect(page.getByTestId('asking')).toContainText('KONU is not quoting these'); await expect(page.getByRole('heading', { name: 'Amenities' })).toBeVisible(); await page.goto('/project/my-home-grava'); await expect(page.getByTestId('price')).toContainText('not found a dependable price'); await expect(page.getByText(/^Builder’s figures, checked/)).toBeVisible();
});
test('unknown addresses are not found, and the old survey page leads to the one map', async ({ page, request }) => {
  for (const u of ['/property/NOPE-1', '/project/nope', '/homes/nope']) expect((await request.get(u)).status()).toBe(404); expect((await request.get('/api/search?bounds=1,2')).status()).toBe(400); expect((await request.get('/api/nope')).status()).toBe(404); expect((await request.get('/api/ask')).status()).toBe(405);
  await page.goto('/parcels'); await expect(page).toHaveURL(/\/search/); await expect(page.getByTestId('count')).toContainText('projects'); await expect(page.locator('a[href*="/parcels"]')).toHaveCount(0);
});
test('a project page separates what is on record from what nobody has checked', async ({ page, request }) => {
  await page.goto('/project/my-home-bhooja'); const legal = page.getByTestId('legal'); await expect(legal).toContainText('83/1'); await expect(legal.locator('[data-finding=none]').first()).toContainText('No number found'); await expect(legal.locator('[data-finding=differs]')).toContainText('do not line up');
  const checks = page.getByTestId('checks'); await expect(checks.locator('details')).toHaveCount(8); await checks.getByText('Encumbrance certificate', { exact: true }).first().click(); await expect(checks.getByRole('link', { name: /Open Registration/ })).toHaveAttribute('href', 'https://registration.telangana.gov.in'); await expect(checks).toContainText('Survey 83/1');
  const src = await (await request.get('/sources')).text(); expect(src).toContain('TG RERA public project map'); expect(src).toContain('has not listed any homes');
});
test('the list switches between photos and a table, and sorts, without losing the map', async ({ page }) => {
  await page.goto('/search'); await expect(page.getByTestId('projects')).toBeVisible(); await page.getByRole('button', { name: 'Table', exact: true }).click(); await expect(page.getByTestId('project-table')).toBeVisible(); await expect(page.getByTestId('map')).toBeVisible(); await expect(page).toHaveURL(/layout=table/);
  await page.getByRole('button', { name: /^Sort:/ }).click(); await page.getByRole('radio', { name: 'Name, A to Z' }).click(); await expect(page).toHaveURL(/order=name/); const names = page.getByTestId('project-table').getByRole('rowheader'); await expect(names.first()).not.toHaveText('My Home Bhooja'); const n = (await names.allInnerTexts()).slice(0, 20).map((x) => x.trim().toLowerCase().replace(/[^a-z0-9]/g, '')); expect(n[0]! <= n[10]!).toBe(true);
});
test('a saved project and a saved search are still there after a reload', async ({ page }) => {
  await page.goto('/search?area=kokapet'); await page.getByTestId('projects').getByRole('button', { name: /^Save / }).first().click(); await page.getByRole('button', { name: 'Completed' }).click(); await page.getByRole('button', { name: 'Save search' }).click(); await expect(page.getByText('Search saved')).toBeVisible();
  await page.goto('/search'); await page.getByRole('button', { name: /^Saved/ }).click(); const d = page.getByRole('dialog', { name: 'Saved' }); await expect(d.getByRole('button', { name: /^Remove (?!search)/ })).toHaveCount(1); await d.getByRole('button', { name: 'Kokapet, Completed', exact: true }).click(); await expect(page).toHaveURL(/has=done.*area=kokapet/); await expect(page.getByTestId('boundary')).toHaveText('Inside Kokapet');
});
test('with no deeds loaded a project says so, and never calls the title clear', async ({ page, request }) => {
  await page.goto('/project/my-home-bhooja'); await expect(page.getByTestId('deeds')).toContainText('No deeds loaded for this land yet'); await expect(page.getByTestId('deeds')).toContainText('does not mean the title is clear'); expect((await request.get('/api/land?project=nope')).status()).toBe(404); expect((await request.get('/api/land')).status()).toBe(400);
});
test('the price filter and price order use only projects with a known price', async ({ page }) => {
  await page.goto('/search?at=17.43,78.33,10.50'); await page.getByRole('button', { name: 'Price', exact: true }).click(); await page.getByRole('radio', { name: 'Up to ₹2 Cr' }).click(); await expect(page).toHaveURL(/budget=2/); await expect(page.getByTestId('projects')).not.toContainText('Price not published'); await expect(page.getByTestId('projects')).not.toContainText('My Home Vyoma');
  await page.getByRole('button', { name: /^Sort:/ }).click(); await page.getByRole('radio', { name: 'Price, low to high' }).click(); await expect(page.getByTestId('projects').getByRole('listitem').first()).toContainText('My Home Udyan');
});
test('a project opens with its pictures, and they open full screen', async ({ page }) => {
  await page.goto('/project/my-home-vyoma'); const g = page.getByTestId('gallery'); await expect(g.getByRole('button', { name: /^Open picture 1 of / })).toBeVisible(); expect(await g.getByRole('button', { name: /^Open picture/ }).count()).toBeGreaterThanOrEqual(5); await expect(g.getByRole('link', { name: /360° street view/ })).toHaveAttribute('href', /map_action=pano&viewpoint=17\.41/);
  await g.getByRole('button', { name: /^Open picture 1 of / }).click(); const v = page.getByTestId('viewer'); await expect(v).toContainText(/1 of \d/); await page.keyboard.press('ArrowRight'); await expect(v).toContainText(/2 of \d/); await v.getByRole('button', { name: 'Previous picture' }).click(); await expect(v).toContainText(/1 of \d/); await page.keyboard.press('Escape'); await expect(v).toHaveCount(0);
});
test('the demo project has something real in every section, with 3D only on request', async ({ page }) => {
  await page.goto('/project/my-home-vyoma'); for (const id of ['full-cost', 'near', 'building']) await expect(page.getByTestId(id)).toBeVisible(); await expect(page.getByTestId('near')).toContainText('Oakridge International School'); await expect(page.getByTestId('building')).toContainText('Towers 1 to 6');
  const emi = page.getByTestId('emi'), was = await emi.innerText(); await page.getByRole('button', { name: '4 BHK, 4,197 sq ft' }).click(); await expect(emi).not.toHaveText(was); await expect(page.getByTestId('deeds')).toContainText('No deeds loaded'); await expect(page.locator('canvas')).toHaveCount(0); await expect(page.getByRole('button', { name: 'Open the site in 3D' })).toHaveCount(1);
  await page.goto('/search'); await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 }); await expect(page.getByRole('button', { name: /3D/ })).toHaveCount(0);
});
test('Ask KONU opens everything on the project, then the question form', async ({ page }) => {
  await page.goto('/project/my-home-vyoma'); await page.getByRole('button', { name: 'Ask KONU about it' }).filter({ visible: true }).click(); const k = page.getByTestId('pack'); for (const t of ['₹2.97 Cr to ₹4.78 Cr', 'Play the video', '22.34 acres', 'P02400010883', 'Continental Hospitals', 'Not a KONU quote', 'not this project', 'CC BY-SA 4.0']) await expect(k).toContainText(t);
  await k.getByRole('button', { name: /^Open picture/ }).first().click(); await expect(page.getByTestId('viewer')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByTestId('viewer')).toHaveCount(0); await expect(k).toBeVisible(); await page.getByRole('button', { name: 'Ask a question' }).click(); await expect(page.getByTestId('enquiry')).toContainText('My Home Vyoma'); await expect(k).toHaveCount(0);
});
test('no page names the listing sites our figures were read from', async ({ request }) => {
  for (const u of ['/project/my-home-vyoma', '/project/my-home-akrida', '/sources', '/search', '/api/projects?bounds=78.34,17.40,78.37,17.43']) { const r = await request.get(u); expect(r.ok(), u).toBe(true); expect(await r.text(), u).not.toMatch(/square ?yards|nobroker|propnewz|aurum|razorpay|brigadegroup/i); }
});
test('My Home Akrida is filled in too, and its 3D view opens only when asked for', async ({ page }) => {
  await page.goto('/project/my-home-akrida'); await expect(page.getByTestId('building')).toContainText('37th floor roof slab done'); await expect(page.getByTestId('asking')).toContainText('1,926 sq ft'); await expect(page.getByTestId('land-note')).toContainText('do not match'); await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ask KONU about it' }).filter({ visible: true }).click(); const k = page.getByTestId('pack'); await expect(k).toContainText('Filmed at the site'); await expect(k).toContainText('Artist’s views, not photos'); await k.getByRole('button', { name: 'Open the 3D view' }).click(); await expect(k).toHaveCount(0);
  const s = page.getByTestId('scene'); await expect(s).toBeInViewport(); await s.getByRole('button', { name: 'Open the site in 3D' }).click(); await expect(s).toHaveAttribute('data-ready', 'true', { timeout: 45_000 }); await s.getByRole('button', { name: 'Night' }).click(); await expect(s.getByTestId('sun')).toContainText('below the horizon');
});
test('without WebGL the 3D view shows the plan and says why', async ({ page }) => {
  await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, k: string, ...a: unknown[]) { return k.startsWith('webgl') ? null : (get as (...x: unknown[]) => unknown).call(this, k, ...a); } as typeof get; });
  await page.goto('/project/my-home-akrida'); const s = page.getByTestId('scene'); await s.getByRole('button', { name: 'Open the site in 3D' }).click(); await expect(s).toContainText('cannot show the 3D scene');
});
test('on a phone the ask button stays in reach, and long lists open on request', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/project/my-home-akrida'); const near = page.locator('#nearby-s'); await expect(near).not.toContainText('AIG Hospitals'); await near.getByRole('button', { name: 'Show all 17 places' }).click(); await expect(near).toContainText('AIG Hospitals');
  await page.locator('#legal').scrollIntoViewIfNeeded(); await page.locator('#legal').evaluate((x) => x.scrollIntoView()); await expect(page.locator('[data-section=legal]')).toHaveAttribute('aria-current', 'location'); await expect(page.locator('[data-section=legal]')).toBeInViewport();
  const bar = page.getByTestId('ask-bar'); await expect(bar).toBeInViewport(); await expect(bar).toContainText('₹1.16 Cr to ₹1.88 Cr'); await bar.getByRole('button', { name: 'Ask KONU about it' }).click(); await expect(page.getByTestId('pack')).toBeVisible();
});
