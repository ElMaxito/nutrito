// Captures the README screenshots (390×844 @2x) into docs/screenshots/.
// Run on a FRESH database right after seed.mjs: node scripts/e2e/seed.mjs && node scripts/e2e/screenshots.mjs
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BASE, finish, launch, mobile, step, watch } from './lib.mjs';

const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const browser = await launch();
const page = await (await browser.newContext({ ...mobile, locale: 'en-US' })).newPage();
const problems = watch(page);
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });

// Fill the day a bit: add the saved meal to Dinner.
await page.goto(`${BASE}/meals`);
await page.getByRole('button', { name: 'Add to diary' }).first().click();
await page.getByRole('dialog').getByRole('button', { name: 'Dinner', exact: true }).click();
await page.getByRole('button', { name: 'Add to Dinner' }).click();
await page.getByRole('link', { name: 'Diary' }).click();
await page.getByRole('region', { name: 'Dinner' }).waitFor();
await page.waitForTimeout(5500); // let the toast go away
await shot('diary');
step('diary.png');

await page.getByRole('link', { name: 'Progress' }).click();
await page.getByText('Calories per day').waitFor();
await page.waitForTimeout(1200);
await shot('progress');
step('progress.png');

await page.getByRole('link', { name: 'Meals' }).click();
await page.getByText('Red lentil dal').first().waitFor();
await page.waitForTimeout(800);
await shot('meals');
step('meals.png');

finish(problems);
await browser.close();
