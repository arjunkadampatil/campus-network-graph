// Captures README screenshots from the running preview build (npm run preview).
import { chromium } from '@playwright/test';

const OUT = new URL('../../docs/screenshots/', import.meta.url);
const BASE = process.env.BASE_URL ?? 'http://localhost:4181';

const browser = await chromium.launch({ channel: 'chrome' });
async function shoot(name, { path, theme = 'light', width = 1440, height = 900, full = false, wait = 800, click } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1, colorScheme: theme });
  await context.addInitScript((t) => localStorage.setItem('theme', t), theme);
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`);
  await page.locator('h1').first().waitFor();
  await page.waitForLoadState('networkidle');
  if (click) await page.getByRole('button', { name: click }).click();
  await page.waitForTimeout(wait);
  await page.screenshot({ path: new URL(`${name}.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1'), fullPage: full });
  await context.close();
}

await shoot('overview', { path: '/', full: true });
await shoot('explore', { path: '/explore?id=S001', wait: 2500 });
await shoot('paths-dark', { path: '/paths', theme: 'dark', wait: 6000 });
await shoot('small-world', { path: '/small-world', full: true });
await shoot('your-network', { path: '/your-network', click: 'Try a fictional sample', full: true });
await shoot('mobile-explore', { path: '/explore?id=S001', width: 360, height: 780, wait: 2500 });
await shoot('mobile-overview-dark', { path: '/', width: 360, height: 780, theme: 'dark' });
await browser.close();
