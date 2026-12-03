import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.env.BASE_URL ?? 'http://localhost:8788';
// Use a preinstalled Chromium when available (e.g. Claude Code cloud), else Playwright's own.
const exe = process.env.CHROMIUM_PATH ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const step = (s) => console.log('•', s);

await page.goto(`${BASE}/diary`);
await page.getByText('Nudeln Pasta aus 100% Kichererbsen').waitFor();
await page.waitForTimeout(1200);
await shot('01-diary');
step('diary renders with seeded entries');

const kcal = async () => (await page.locator('svg[role=img]').getAttribute('aria-label'));
step(`summary: ${await kcal()}`);

// Add via picker → recent → amount
await page.getByRole('button', { name: 'Add food to Lunch' }).click();
await page.getByRole('dialog').waitFor();
await page.waitForTimeout(400);
await shot('02-picker-recent');
await page.getByRole('button', { name: /Linsen rot/ }).first().click();
await page.getByRole('button', { name: 'Add', exact: true }).waitFor();
await shot('03-picker-amount');
await page.getByLabel('Amount').fill('90');
await page.getByRole('button', { name: 'Add', exact: true }).click();
await page.getByText('Linsen rot').first().waitFor();
step(`added Linsen → ${await kcal()}`);

// Search in picker
await page.getByRole('button', { name: 'Add food to Snacks' }).click();
await page.getByPlaceholder('Search your items…').fill('tofu');
await page.waitForTimeout(300);
await shot('04-picker-search');
await page.keyboard.press('Escape');

// Edit entry: change amount
await page.getByRole('button', { name: 'Edit Bio Knoblauch' }).click();
await page.getByLabel('Amount').fill('10');
await page.waitForTimeout(400);
  await shot('05-edit-entry');
await page.getByRole('button', { name: 'Save' }).click();
await page.getByText('10 g').first().waitFor();
step('edited Knoblauch to 10 g');

// Move entry to dinner
await page.getByRole('button', { name: 'Edit Gemüsezwiebeln' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Dinner' }).click();
await page.waitForTimeout(300);
step('moved Gemüsezwiebeln to dinner');

// Delete + undo
await page.getByRole('button', { name: 'Edit My Veggie Tofu geräuchert' }).click();
await page.getByRole('button', { name: 'Delete' }).click();
await page.getByRole('button', { name: 'Undo' }).last().waitFor();
await shot('06-deleted-undo');
const before = await page.getByText('My Veggie Tofu geräuchert').count();
await page.getByRole('button', { name: 'Undo' }).last().click();
await page.getByText('My Veggie Tofu geräuchert').first().waitFor();
step(`delete+undo ok (visible while deleted: ${before})`);

// Persisted to server?
await page.waitForTimeout(800);
const day = await page.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});
const server = await (await fetch(`${BASE}/api/entries?from=${day}`)).json();
step(`server now has ${server.length} entries today: ${server.map((e) => `${e.mealType}:${e.item.name.split(' ')[0]}:${e.item.servingSize}`).join(', ')}`);

// Reload → instant from cache + consistent with server
await page.reload();
await page.getByText('Linsen rot').first().waitFor({ timeout: 3000 });
step('reload shows the same state');

// Previous day
await page.getByRole('button', { name: 'Previous day', exact: true }).click();
await page.getByText('Haferflocken zart').first().waitFor();
await page.waitForTimeout(500);
await shot('07-yesterday');
step('previous day navigation');
await page.getByRole('button', { name: 'Today', exact: true }).click();

// Other tabs
for (const [tab, name, wait] of [['Progress', '08-progress', 'Calories per day'], ['Meals', '09-meals', 'Kichererbsen-Pasta mit Tofu'], ['Items', '10-items', 'Haferflocken zart']]) {
  await page.getByRole('link', { name: tab }).click();
  await page.getByText(wait).first().waitFor();
  await page.waitForTimeout(900);
  await shot(name);
  step(`${tab} tab`);
}
await page.getByRole('link', { name: 'Progress' }).click();
await page.getByText('Weight').first().scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await shot('11-progress-weight');

// Items → edit form
await page.getByRole('link', { name: 'Items' }).click();
await page.getByText('Linsen rot').first().click();
await page.getByRole('dialog').waitFor();
await page.waitForTimeout(300);
await shot('12-item-edit');
await page.keyboard.press('Escape');

// Meals → add to diary
await page.getByRole('link', { name: 'Meals' }).click();
await page.getByRole('button', { name: 'Add to diary' }).click();
await page.getByRole('dialog').getByRole('button', { name: 'Snacks', exact: true }).click();
await page.getByRole('button', { name: 'Add to Snacks' }).click();
await page.getByRole('link', { name: 'Diary' }).click();
await page.getByRole('region', { name: 'Snacks' }).waitFor();
await page.waitForTimeout(700);
await page.screenshot({ path: `${OUT}13-diary-full.png`, fullPage: false });
step(`meal preset added → ${await kcal()}`);

// Desktop
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForTimeout(500);
await shot('14-desktop');

console.log('\nconsole errors:', errors.length ? errors : 'none');
if (errors.length) process.exitCode = 1;
await browser.close();
