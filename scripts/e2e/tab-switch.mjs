// Newer browsers return a Promise from element.scrollTo(). Simulate that and switch tabs.
import { BASE, finish, launch, watch } from './lib.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.addInitScript(() => {
  const original = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (...args) {
    original.apply(this, args);
    return Promise.resolve();
  };
});
const errors = watch(page);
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
console.log('error screens shown:', shown);
finish(errors);
if (shown) process.exitCode = 1;
await browser.close();
