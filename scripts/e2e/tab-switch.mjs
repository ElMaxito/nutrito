// Newer browsers return a Promise from element.scrollTo(). Simulate that and switch tabs.
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:8788';
// Use a preinstalled Chromium when available (e.g. Claude Code cloud), else Playwright's own.
const exe = process.env.CHROMIUM_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.addInitScript(() => {
  const original = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (...args) {
    original.apply(this, args);
    return Promise.resolve();
  };
});
const errors = [];
page.on('console', (m) => m.type() === 'error' && /\[ui\]/.test(m.text()) && errors.push(m.text().slice(0, 120)));
await page.goto(`${BASE}/diary`);
await page.getByRole('link', { name: 'Progress' }).waitFor();
let shown = 0;
for (const tab of ['Progress', 'Meals', 'Items', 'Diary']) {
  await page.getByRole('link', { name: tab }).click();
  await page.waitForTimeout(700);
  if (await page.getByText('Something went wrong on this page.').isVisible()) {
    shown++;
    console.log(`• ${tab}: ERROR "${await page.locator('p.break-words').textContent()}"`);
  } else console.log(`• ${tab}: ok`);
}
console.log('errors shown:', shown, errors);
if (shown) process.exitCode = 1;
await browser.close();
