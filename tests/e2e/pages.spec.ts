import { expect, test } from '@playwright/test';

test('a property link renders on the server and answers from its stored fields', async ({ page, request }) => {
  const html = await (await request.get('/property/KN-00001')).text(); expect(html).toContain('application/ld+json'); expect(html).toContain('Demo data'); expect(html).toContain('noindex');
  await page.goto('/property/KN-00001'); await page.getByRole('button', { name: 'Which way does it face?' }).click(); await expect(page.getByText('From: Facing')).toBeVisible();
});
test('an enquiry needs consent, then is stored', async ({ page }) => {
  await page.goto('/property/KN-00002'); await page.getByRole('button', { name: 'Ask for a visit' }).click(); const f = page.getByTestId('enquiry'); await f.getByRole('button', { name: 'Ask for this visit' }).click(); await expect(f).toContainText('Tick the box'); await expect(f).toContainText('Pick a day');
  await f.getByLabel('Name', { exact: true }).fill('Test Person'); await f.getByLabel('Mobile number').fill('98765 43210'); await f.getByRole('group', { name: 'Day' }).getByRole('button').first().click(); await f.getByRole('button', { name: '11:30' }).click(); await f.getByRole('checkbox').check();
  // A form sent within 1.2 seconds is treated as a bot: it gets the normal reply and is not stored. Wait like a person, and check what was sent.
  await page.waitForTimeout(1300); const [sent] = await Promise.all([page.waitForRequest((r) => r.url().includes('/api/enquiries') && r.method() === 'POST'), f.getByRole('button', { name: 'Ask for this visit' }).click()]);
  expect(sent.postDataJSON().openedMs).toBeGreaterThanOrEqual(1200); await expect(page.getByText('Visit requested')).toBeVisible();
});
test('the 3D scene follows the time and falls back to pictures', async ({ page }) => {
  await page.goto('/property/KN-00001'); const s = page.getByTestId('scene'); await s.scrollIntoViewIfNeeded(); await s.getByRole('button', { name: /sun move/ }).click(); await expect(s).toHaveAttribute('data-ready', 'true', { timeout: 45_000 });
  await s.getByRole('button', { name: 'Night' }).click(); await expect(s.getByTestId('sun')).toContainText('below the horizon'); await s.getByRole('button', { name: '3D quality' }).click(); await s.getByRole('button', { name: 'Use pictures instead' }).click(); await expect(s).toHaveAttribute('data-mode', 'pictures');
});
test('without WebGL the scene shows pictures and says why', async ({ page }) => {
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) { return t.startsWith('webgl') ? null : (g as (...x: unknown[]) => unknown).call(this, t, ...a); } as typeof g; });
  await page.goto('/property/KN-00001'); const s = page.getByTestId('scene'); await s.getByRole('button', { name: /sun move/ }).click(); await expect(s).toContainText('cannot show the 3D scene');
});
test('a real project shows its plan, facts and source, and no price', async ({ page }) => {
  await page.goto('/project/my-home-vyoma'); await expect(page.getByRole('button', { name: /^Tower 5,/ })).toBeVisible(); await page.getByRole('button', { name: /^Tower 5,/ }).press('Enter'); await expect(page.getByRole('heading', { name: 'Tower 5' })).toBeVisible(); expect(await page.getByTestId('project-page').innerText()).not.toContain('₹'); await expect(page.getByText(/^Source:/).first()).toBeVisible();
});
test('unknown addresses are not found, and the parcel explorer still works', async ({ page, request }) => {
  for (const u of ['/property/NOPE-1', '/project/nope', '/homes/nope']) expect((await request.get(u)).status()).toBe(404); expect((await request.get('/api/search?bounds=1,2')).status()).toBe(400); expect((await request.get('/api/nope')).status()).toBe(404); expect((await request.get('/api/ask')).status()).toBe(405);
  await page.goto('/parcels'); await expect(page.getByRole('combobox').first()).toBeVisible();
});
test('a project page separates what is on record from what nobody has checked', async ({ page, request }) => {
  await page.goto('/project/my-home-bhooja'); const legal = page.getByTestId('legal'); await expect(legal).toContainText('83/1'); await expect(legal.locator('[data-finding=none]').first()).toContainText('No number found'); await expect(legal.locator('[data-finding=differs]')).toContainText('do not line up');
  const checks = page.getByTestId('checks'); await expect(checks.locator('details')).toHaveCount(8); await checks.getByText('Encumbrance certificate', { exact: true }).first().click(); await expect(checks.getByRole('link', { name: /Open Registration/ })).toHaveAttribute('href', 'https://registration.telangana.gov.in'); await expect(checks).toContainText('Survey 83/1');
  const src = await (await request.get('/sources')).text(); expect(src).toContain('TG RERA public project map'); expect(src).toContain('made up');
});
