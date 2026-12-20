import { expect, test, type Page } from '@playwright/test';

const PAGES = [
  ['/', /How a class of \d+ students/],
  ['/explore', 'Explore the student network'],
  ['/paths', 'Path finder'],
  ['/small-world', 'Is it a small world?'],
  ['/your-network', 'Analyse your own network'],
  ['/methods', 'Methods & limitations'],
  ['/about', 'About this project'],
] as const;

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

for (const [path, heading] of PAGES) {
  test(`${path} renders without console errors`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'no horizontal scroll').toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test('unknown routes show the not-found page', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('explore: search selects a student and shows their metrics', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/explore');
  const input = page.getByLabel('Find a student');
  await expect(input).toBeEnabled();
  await input.fill('S007');
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page).toHaveURL(/id=S007/);
  await expect(page.getByRole('heading', { name: 'S007', level: 2 })).toBeVisible();
  await expect(page.getByRole('complementary').getByText('PageRank', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page).not.toHaveURL(/id=/);
  expect(errors).toEqual([]);
});

test('explore: clicking the canvas selects a node', async ({ page }) => {
  await page.goto('/explore');
  await expect(page.getByLabel('Find a student')).toBeEnabled();
  await page.waitForTimeout(1500); // let the layout settle
  const canvas = page.locator('canvas');
  const box = (await canvas.boundingBox())!;
  for (let y = 0.3; y <= 0.7; y += 0.05) {
    for (let x = 0.3; x <= 0.7; x += 0.05) {
      await canvas.click({ position: { x: box.width * x, y: box.height * y } });
      if (/id=S\d{3}/.test(page.url())) return;
    }
  }
  throw new Error('no node was hit');
});

test('path finder: walk finishes and reports a loop-erased path', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/paths');
  await page.getByText('Instant').click();
  await expect(page.getByText(/^\d+ links?: S\d{3}/).first()).toBeVisible();
  await expect(page.getByText(/As short as the BFS path|more than the shortest/)).toBeVisible();
  await page.getByRole('button', { name: 'Random pair' }).click();
  await expect(page.getByText(/As short as the BFS path|more than the shortest/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('your network: the fictional sample is analysed in the browser', async ({ page }) => {
  const errors = collectErrors(page);
  const uploads: string[] = [];
  page.on('request', (r) => r.method() !== 'GET' && uploads.push(r.url()));
  await page.goto('/your-network');
  await page.getByRole('button', { name: 'Try a fictional sample' }).click();
  await expect(page.getByRole('heading', { name: /420 connections/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Top companies' })).toBeVisible();
  await page.getByLabel('Choose Connections.csv').setInputFiles({ name: 'Connections.csv', mimeType: 'text/csv', buffer: Buffer.from('First Name,Last Name,Company,Position,Connected On\nA,B,Acme,Engineer,01 Feb 2024\n') });
  await expect(page.getByRole('heading', { name: /Connections\.csv: 1 connections/ })).toBeVisible();
  await page.getByLabel('Choose Connections.csv').setInputFiles({ name: 'other.csv', mimeType: 'text/csv', buffer: Buffer.from('x,y\n1,2\n') });
  await expect(page.getByRole('alert')).toContainText('does not look like');
  expect(uploads).toEqual([]);
  expect(errors).toEqual([]);
});

test('dark mode toggles and persists', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  const wasDark = await html.evaluate((el) => el.classList.contains('dark'));
  await page.getByRole('button', { name: /Switch to (dark|light) mode/ }).click();
  await expect(html).toHaveClass(wasDark ? /^(?!.*dark)/ : /dark/);
  await page.reload();
  await expect(html).toHaveClass(wasDark ? /^(?!.*dark)/ : /dark/);
});

test('navigation reaches every page from the menu', async ({ page }) => {
  await page.goto('/');
  for (const [name, heading] of [
    ['Small world', 'Is it a small world?'],
    ['Methods', 'Methods & limitations'],
    ['Overview', /How a class/],
  ] as const) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
});
