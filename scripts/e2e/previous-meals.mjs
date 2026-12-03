import { BASE, SHOTS as OUT, finish, launch, mobile, step, watch } from './lib.mjs';

const browser = await launch();
const ctx = await browser.newContext(mobile);
const page = await ctx.newPage();
const errors = watch(page);
const kcal = () => page.locator('svg[role=img]').getAttribute('aria-label');

await page.goto(`${BASE}/diary`);
await page.getByText('Nudeln Pasta aus 100% Kichererbsen').first().waitFor();
step(`start: ${await kcal()}`);

// 1) Previous meals: two taps
await page.getByRole('button', { name: 'Add a previous meal to Dinner' }).click();
await page.getByText('Tap a meal from the last two weeks').waitFor();
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}30-previous-meals.png` });
const rows = await page.getByRole('dialog').getByRole('listitem').count();
await page.getByRole('dialog').getByRole('listitem').first().getByRole('button').click();
await page.getByRole('button', { name: 'Undo' }).waitFor();
step(`previous meal added in 2 taps (${rows} options) → ${await kcal()}`);
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}31-after-previous.png` });

// Undo removes it again
const before = await kcal();
await page.getByRole('button', { name: 'Undo' }).click();
await page.waitForTimeout(800);
step(`undo: ${before} → ${await kcal()}`);

await page.getByRole('link', { name: 'Progress' }).click();
await page.getByText('Calories per day').waitFor();

// 3) Navigation bar always on screen
const box = await page.getByRole('navigation').boundingBox();
step(`navbar visible: top=${Math.round(box.y)} bottom=${Math.round(box.y + box.height)} of 844`);
await page.screenshot({ path: `${OUT}32-progress-after-reload.png` });

finish(errors);
await browser.close();
