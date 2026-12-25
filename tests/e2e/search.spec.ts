import { expect, test, type Page } from '@playwright/test';

const ready = async (page: Page) => { await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 }); await expect(page.locator('.pill').first()).toBeVisible(); await page.waitForTimeout(700); };
const count = async (page: Page) => Number((await page.getByTestId('count').innerText()).match(/[\d,]+/)![0].replaceAll(',', ''));

test('the count, the list and the pins agree, and follow the map', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page);
  const agree = async () => { const [res] = await Promise.all([page.waitForResponse((r) => r.url().includes('/api/search')), page.getByRole('button', { name: 'Zoom in' }).click()]); const j = await res.json(); await expect.poll(() => count(page)).toBe(j.total); return j; };
  const a = await agree(), b = await agree();
  expect(b.total).toBeLessThanOrEqual(a.total); if (b.pins.kind === 'points') expect(b.pins.points).toHaveLength(b.total);
  await expect(page.locator('article')).toHaveCount(Math.min(40, b.total)); expect(page.url()).toContain('at=');
});
test('a card and its pin highlight each other, and a preview stays inside the map', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page);
  await page.locator('article').first().hover(); await expect(page.locator('.pin[data-hot=true]')).toHaveCount(1);
  const before = await count(page), url = page.url(); await page.locator('.pin:not([data-unit=true]) .pill').nth(2).click();
  const card = page.getByTestId('preview'); await expect(card).toBeVisible(); await page.waitForTimeout(500);
  const c = (await card.boundingBox())!, m = (await page.getByTestId('map').boundingBox())!; expect(c.x).toBeGreaterThanOrEqual(m.x); expect(c.y).toBeGreaterThanOrEqual(m.y); expect(c.x + c.width).toBeLessThanOrEqual(m.x + m.width); expect(c.y + c.height).toBeLessThanOrEqual(m.y + m.height);
  expect(await count(page)).toBe(before); expect(page.url()).toBe(url); await page.keyboard.press('Escape'); await expect(card).toHaveCount(0);
});
test('a home opens at its own address and Back restores the search', async ({ page }) => {
  await page.goto('/search?bhk=3'); await ready(page); const n = await count(page), list = page.locator('#homes');
  await list.evaluate((e) => e.scrollTo(0, 900)); await page.waitForTimeout(300); const top = await list.evaluate((e) => e.scrollTop), url = page.url();
  await page.locator('article h3 a').nth(4).click(); await expect(page).toHaveURL(/\/property\/KN-/); await expect(page.getByTestId('property')).toBeVisible();
  await page.goBack(); await expect(page.getByTestId('overlay')).toHaveCount(0); expect(page.url()).toBe(url); expect(await count(page)).toBe(n); expect(await list.evaluate((e) => e.scrollTop)).toBe(top);
});
test('filters show the count before they are applied, and can be removed', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); await page.getByRole('button', { name: 'Filters' }).click(); const d = page.getByRole('dialog', { name: 'Filters' });
  await d.getByRole('button', { name: 'Villa', exact: true }).click(); await page.waitForTimeout(900); const show = d.getByRole('button', { name: /^Show \d/ }), n = Number((await show.innerText()).match(/\d+/)![0]);
  await show.click(); await expect.poll(() => count(page)).toBe(n); await expect(page).toHaveURL(/type=villa/); await page.getByRole('button', { name: 'Remove Villa' }).click(); await expect(page).not.toHaveURL(/type=/);
});
test('no results suggests one filter to remove', async ({ page }) => {
  await page.goto('/search?type=plot&minFloor=30'); await expect(page.getByTestId('empty')).toBeVisible(); await page.getByTestId('empty').getByRole('button', { name: /^Remove/ }).first().click(); await expect(page.locator('article').first()).toBeVisible();
});
test('drawing an area limits the search, and removing it restores it', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); const all = await count(page); await page.getByRole('button', { name: 'Draw an area' }).click(); const m = (await page.getByTestId('map').boundingBox())!;
  const pt = (x: number, y: number): [number, number] => [m.x + m.width * x, m.y + m.height * y]; await page.mouse.move(...pt(0.35, 0.3)); await page.mouse.down(); for (const p of [[0.6, 0.3], [0.62, 0.6], [0.35, 0.62], [0.35, 0.33]] as [number, number][]) await page.mouse.move(...pt(...p), { steps: 6 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Search here' }).click(); await expect(page.getByTestId('boundary')).toHaveText('Drawn area'); await expect.poll(() => count(page)).toBeLessThan(all); await page.getByRole('button', { name: 'Remove outline' }).first().click(); await expect.poll(() => count(page)).toBe(all);
});
test('Ask turns a sentence into filters that can be edited', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); await page.getByRole('combobox', { name: /Search a place/ }).fill('3 BHK villa near Kokapet under 3 crore with a helipad'); await page.keyboard.press('Enter'); const a = page.getByLabel('Ask KONU');
  await expect(a.getByRole('button', { name: 'Remove 3 BHK' })).toBeVisible(); await expect(a.getByRole('button', { name: 'Remove Kokapet' })).toBeVisible(); await a.getByRole('button', { name: 'Remove 3 BHK' }).click(); await a.getByRole('button', { name: 'Apply to the map' }).click(); await expect(page).toHaveURL(/type=villa.*maxPrice=30000000.*area=kokapet/); await expect(page).not.toHaveURL(/bhk/);
  const box = (await a.boundingBox())!, map = (await page.getByTestId('map').boundingBox())!; expect(map.x).toBeGreaterThanOrEqual(box.x + box.width - 1);
});
test('layouts, table sorting and compare', async ({ page }) => {
  await page.goto('/search?mode=buy&layout=grid'); await page.getByRole('button', { name: 'Add to compare' }).nth(0).click(); await page.getByRole('button', { name: 'Add to compare' }).nth(0).click(); await page.getByRole('button', { name: 'Compare 2' }).click();
  const d = page.getByRole('dialog', { name: 'Compare homes' }); await expect(d.getByRole('row')).not.toHaveCount(1); const n = await d.getByRole('row').count(); await d.getByRole('switch').click(); expect(await d.getByRole('row').count()).toBeLessThanOrEqual(n); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Layout/ }).click(); await page.getByRole('radio', { name: 'Table' }).click(); await expect(page).toHaveURL(/layout=table/); await page.getByRole('button', { name: 'Price', exact: true }).last().click(); await expect(page).toHaveURL(/sort=priceAsc/);
});
test('a survey pointer opens its record', async ({ page }) => {
  await page.goto('/search?at=17.4085,78.3262,15.90'); await expect(page.getByText('Tap a survey number for its record')).toBeVisible({ timeout: 40_000 }); const m = (await page.getByTestId('map').boundingBox())!; await page.waitForTimeout(800); await page.mouse.click(m.x + m.width * 0.5, m.y + m.height * 0.62);
  const p = page.getByTestId('parcel'); await expect(p).toBeVisible(); await expect(p).toContainText('Survey number'); await expect(p).toContainText('Coming soon');
});
test('search still works when the map service is down', async ({ page }) => {
  await page.route(/openfreemap/, (r) => r.abort()); await page.goto('/search?mode=buy'); await expect(page.getByText('The street map did not load')).toBeVisible(); await expect(page.locator('article').first()).toBeVisible();
});
test('phone: the sheet has three heights and opens a home @phone', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); const s = page.locator('[data-stop]'), grip = page.locator('[data-grip]'); await expect(s).toHaveAttribute('data-stop', 'peek'); await grip.focus(); await page.keyboard.press('ArrowUp'); await expect(s).toHaveAttribute('data-stop', 'half'); await page.keyboard.press('ArrowUp'); await expect(s).toHaveAttribute('data-stop', 'full');
  await page.locator('article h3 a').first().click(); await expect(page.getByTestId('property')).toBeVisible(); expect(await page.evaluate(() => document.querySelector('[data-testid=overlay]')!.scrollWidth)).toBeLessThanOrEqual(390);
});
test('dragging from a price pin moves the map and does not open the home', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); const pill = page.locator('.pin:not([data-unit=true]) .pill').nth(1), b = (await pill.boundingBox())!, url = page.url();
  await page.mouse.move(b.x + 20, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 140, b.y + 90, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up();
  await expect.poll(() => page.url()).not.toBe(url); expect(page.url()).toContain('at='); await expect(page.getByTestId('preview')).toHaveCount(0);
});
test('a blocked location says how to allow it and keeps the map where it is', async ({ page }) => {
  await page.goto('/search?mode=buy'); await ready(page); const n = await count(page); await page.getByRole('button', { name: /location|where I am|find me/i }).click(); await expect(page.getByText(/Location is blocked/)).toBeVisible(); expect(await count(page)).toBe(n);
});

/* ---- real projects, the default ---- */
test('the search opens on real projects, and demo homes appear only when asked for', async ({ page }) => {
  await page.goto('/search'); await expect(page.getByTestId('count')).toContainText('real projects'); await expect(page.getByTestId('projects').getByRole('link', { name: 'My Home Bhooja' })).toBeVisible(); await expect(page.locator('article')).toHaveCount(0); await expect(page.getByText('Demo data')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Buy' }).click(); await expect(page).toHaveURL(/mode=buy/); await expect(page.getByTestId('demo-note')).toContainText('made up'); await expect(page.locator('article').first()).toBeVisible();
  await page.getByTestId('demo-note').getByRole('button').click(); await expect(page).not.toHaveURL(/mode=/); await expect(page.getByTestId('projects')).toBeVisible();
});
test('a RERA number finds its project, even one without a pin', async ({ page }) => {
  await page.goto('/search'); const box = page.getByRole('combobox', { name: /Search a place/ }); await box.fill('P02400002188'); await page.getByRole('option', { name: /14TH Residency/i }).click(); await expect(page).toHaveURL(/\/project\/P02400002188/); await expect(page.getByTestId('legal')).toContainText('P02400002188'); await expect(page.getByText('There is no pin for this project')).toBeVisible();
  await page.goBack(); await expect(page.getByTestId('overlay')).toHaveCount(0); await box.fill('kokapet'); await page.getByRole('option', { name: /See all \d+ projects/ }).click(); await expect(page).toHaveURL(/find=kokapet/); await expect(page.getByTestId('count')).toContainText('found');
});
test('a register dot opens its card and then its legal record', async ({ page }) => {
  await page.goto('/search?find=P02400009227'); await expect(page.getByTestId('map')).toHaveAttribute('data-ready', 'true', { timeout: 30_000 }); await page.getByRole('button', { name: /^Show Godrej Madison Avenue/ }).click(); const card = page.getByTestId('record'); await expect(card).toContainText('P02400009227'); await card.getByRole('button', { name: 'Open the legal record' }).click(); await expect(page.getByTestId('overlay').getByTestId('legal')).toContainText('1 parcel found in Kokapet');
});
