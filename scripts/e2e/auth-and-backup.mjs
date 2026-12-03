// End-to-end test of the built-in accounts against a REAL `wrangler dev` WITHOUT AUTH_DISABLED:
//   rm -rf .wrangler/e2e-auth && npx wrangler dev --port 8789 --persist-to .wrangler/e2e-auth
//   node scripts/e2e/auth-and-backup.mjs            (or: npm run e2e:auth)
// The database must be fresh: the first visitor becomes the owner.
//
// Covers: first-run setup, adding/logging/exporting/deleting an item, restoring the JSON backup,
// a household invite, a partner account in a separate browser, sign-out/sign-in – and fails on any
// console error, uncaught exception, CSP violation or failed request.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { SHOTS, finish, launch, mobile, step, watch } from './lib.mjs';

const BASE = process.env.BASE_URL ?? 'http://localhost:8789';
const OWNER = { email: 'owner@example.com', password: 'correct horse battery' };
const PARTNER = { email: 'partner@example.com', password: 'another long passphrase' };
const ITEM = 'E2E Oat Bar';

const status = await fetch(`${BASE}/api/auth/status`).then((r) => r.json()).catch(() => null);
if (!status) throw new Error(`No server at ${BASE} – start it first (see the header of this file).`);
if (status.mode !== 'builtin') throw new Error(`Expected built-in auth, got "${status.mode}" – start wrangler dev without AUTH_DISABLED.`);
if (status.hasUsers) throw new Error('The database is not fresh (an owner already exists) – rm -rf .wrangler/e2e-auth and restart.');

const browser = await launch();
const lists = []; // one problem list per browser page, see watch()
async function session(label) {
  const ctx = await browser.newContext({ ...mobile, locale: 'en-US' });
  const page = await ctx.newPage();
  lists.push(watch(page, label, BASE));
  return { ctx, page };
}

const userMenu = (page) => page.getByRole('button', { name: 'Account' });
async function menu(page, item) {
  await userMenu(page).click();
  await page.getByRole('menuitem', { name: item }).click();
}
async function signIn(page, { email, password }) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/diary');
}
async function noStuckModal(page, what) {
  const pe = await page.evaluate(() => document.body.style.pointerEvents);
  assert.notEqual(pe, 'none', `body is stuck at pointer-events:none after ${what}`);
  assert.equal(await page.locator('[role=dialog],[role=alertdialog]').count(), 0, `a dialog is still open after ${what}`);
  await page.getByRole('link', { name: 'Diary' }).click(); // the nav must still be clickable
}

// ── 1. First-run owner setup ────────────────────────────────────────────────────────────────
const owner = await session('owner');
const { page } = owner;
await page.goto(`${BASE}/`);
await page.getByText('Welcome to Nutrito – create your account').waitFor();
await page.screenshot({ path: `${SHOTS}auth-01-setup.png` });
await page.getByLabel('Email').fill(OWNER.email);
await page.getByLabel('Password', { exact: true }).fill(OWNER.password);
await page.getByLabel('Confirm password').fill(OWNER.password);
await page.getByRole('button', { name: 'Create account' }).click();
await page.waitForURL('**/diary');
await userMenu(page).waitFor();
await page.getByRole('heading', { name: 'Set your daily macros' }).waitFor();
await page.getByRole('button', { name: 'Save goals & start' }).click();
await page.getByText('Goals saved').waitFor();
assert.equal((await fetch(`${BASE}/api/auth/status`).then((r) => r.json())).hasUsers, true);
step('first visitor became the owner, set daily macros and landed on /diary');

// Verify CSP and security headers are actually served on the app shell.
const rootRes = await fetch(`${BASE}/`);
assert.ok(rootRes.headers.get('content-security-policy')?.includes("default-src 'self'"), 'missing CSP header on /');
assert.equal(rootRes.headers.get('x-frame-options'), 'DENY', 'missing X-Frame-Options header on /');

// Sign-ups are closed after setup.
const closed = await fetch(`${BASE}/api/auth/setup`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'x@example.com', password: 'whatever long' }),
});
assert.equal(closed.status, 403, `second setup must be refused with 403, got ${closed.status}`);
step(`a second setup is refused (${closed.status}) and security headers are served`);

// ── 2. Add item (currency is remembered), log it, export, delete, restore ──────────────────
await page.getByRole('link', { name: 'Items' }).click();
await page.getByRole('button', { name: 'New item' }).click();
await page.getByRole('dialog').waitFor();
assert.equal(await page.getByLabel('Currency').inputValue(), 'EUR', 'default currency');
await page.getByLabel('Name').fill(ITEM);
await page.getByLabel('Package price').fill('2.50');
await page.getByLabel('Package (g)').fill('250');
await page.getByLabel('Currency').fill('usd');
await page.getByLabel('Calories').fill('400');
await page.getByLabel('Protein (g)').fill('10');
await page.getByLabel('Carbs (g)').fill('60');
await page.getByLabel('Fat (g)').fill('12');
await page.screenshot({ path: `${SHOTS}auth-02-new-item.png` });
await page.getByRole('button', { name: 'Save', exact: true }).click();
await page.getByText(`${ITEM} saved to your items`).waitFor();
await page.getByText('2.50 USD').waitFor();
step('item saved with 2.50 USD');

await page.getByRole('button', { name: 'New item' }).click();
await page.getByRole('dialog').waitFor();
assert.equal(await page.getByLabel('Currency').inputValue(), 'USD', 'currency remembered for the next item');
await page.getByRole('button', { name: 'Cancel' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached' });
step('new items default to the remembered currency (USD)');

await page.getByRole('link', { name: 'Diary' }).click();
await page.getByRole('button', { name: 'Add food to Breakfast' }).click();
await page.getByRole('dialog').waitFor();
await page.getByPlaceholder('Search your items…').fill('oat bar');
await page.getByRole('button', { name: new RegExp(ITEM) }).first().click();
await page.getByLabel('Amount').fill('50');
await page.getByRole('button', { name: 'Add', exact: true }).click();
await page.getByRole('region', { name: 'Breakfast' }).getByText(ITEM).waitFor();
await page.waitForTimeout(600);
step('logged 50 g at breakfast');

// Export (browser download of the JSON backup).
await userMenu(page).click();
const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Export my data' }).click()]);
const backupPath = `${SHOTS}auth-backup.json`;
await download.saveAs(backupPath);
const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
assert.ok(backup.foods.some((f) => f.name === ITEM), 'export contains the item');
assert.ok(backup.entries.some((e) => e.item.name === ITEM && e.item.servingSize === 50), 'export contains the diary entry');
assert.ok(download.suggestedFilename().startsWith('nutrito-export-'), 'export file name');
step(`exported ${download.suggestedFilename()} (${backup.foods.length} item(s), ${backup.entries.length} entr(ies))`);

// Delete the item: confirm dialog, the diary keeps its entry, nothing is left blocking the page.
await page.getByRole('link', { name: 'Items' }).click();
await page.getByText(ITEM).first().click();
await page.getByRole('dialog').getByRole('button', { name: 'Delete item' }).click();
const confirm = page.getByRole('alertdialog');
await confirm.getByText(`Delete “${ITEM}”?`).waitFor();
await page.screenshot({ path: `${SHOTS}auth-03-confirm-delete.png` });
await confirm.getByRole('button', { name: 'Delete item' }).click();
await page.getByText(`${ITEM} deleted`).waitFor();
await page.locator('[role=dialog],[role=alertdialog]').first().waitFor({ state: 'detached' });
await page.waitForTimeout(500); // Radix removes the pointer-events lock after the close animation
await page.getByText(ITEM, { exact: true }).waitFor({ state: 'detached' });
await noStuckModal(page, 'deleting an item');
await page.getByRole('region', { name: 'Breakfast' }).getByText(ITEM).waitFor();
assert.equal((await fetch(`${BASE}/api/foods`, { headers: { cookie: await cookieHeader(owner.ctx) } }).then((r) => r.json())).some((f) => f.name === ITEM), false);
step('item deleted: confirm dialog works, diary entry intact, no stuck modal');

// Restore from the backup through the import page.
await menu(page, 'Import backup');
await page.getByText('Restore a file you downloaded').waitFor();
await page.locator('input[type=file]').setInputFiles(backupPath);
await page.getByText('Diary entries').waitFor();
await page.getByRole('button', { name: 'Import backup' }).click();
await page.getByText('Backup imported').waitFor();
await page.screenshot({ path: `${SHOTS}auth-04-imported.png` });
await page.getByRole('link', { name: 'Go to my diary' }).click();
await page.getByRole('link', { name: 'Items' }).click();
await page.getByText(ITEM).first().waitFor();
await page.getByRole('link', { name: 'Diary' }).click();
await page.getByRole('region', { name: 'Breakfast' }).getByText(ITEM).waitFor();
step('backup restored: item is back, diary entry still there exactly once');
assert.equal(await page.getByRole('region', { name: 'Breakfast' }).getByText(ITEM).count(), 1, 'entry is not duplicated');

// ── 3. Household: invite → partner in a fresh browser ──────────────────────────────────────
await owner.ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
await menu(page, 'Household & Account');
await page.getByRole('dialog').getByText('Household invites').waitFor();
await page.getByRole('button', { name: 'Create invite link' }).click();
await page.getByText('Invite link copied').waitFor();
const inviteLink = await page.evaluate(() => navigator.clipboard.readText());
assert.match(inviteLink, new RegExp(`^${BASE}/\\?invite=\\S+$`), 'copied invite link');
await page.screenshot({ path: `${SHOTS}auth-05-invite.png` });
await page.keyboard.press('Escape');
await page.getByRole('dialog').waitFor({ state: 'detached' });
step('invite link created');

const partner = await session('partner');
const p = partner.page;
await p.goto(inviteLink);
await p.getByText('Join this Nutrito household').waitFor();
await p.getByLabel('Email').fill(PARTNER.email);
await p.getByLabel('Password', { exact: true }).fill(PARTNER.password);
await p.getByLabel('Confirm password').fill(PARTNER.password);
await p.getByRole('button', { name: 'Join' }).click();
await p.waitForURL('**/diary');
await userMenu(p).waitFor();
assert.equal(p.url().includes('invite='), false, 'invite code removed from the address bar');
// Diary isolation: the owner's entry is not visible to the partner …
await p.waitForTimeout(800);
assert.equal(await p.getByText(ITEM).count(), 0, "partner must not see the owner's diary");
assert.equal((await p.evaluate(() => fetch('/api/entries?from=2000-01-01').then((r) => r.json()))).length, 0);
// … but the food catalog is shared.
await p.getByRole('link', { name: 'Items' }).click();
await p.getByText(ITEM).first().waitFor();
await p.screenshot({ path: `${SHOTS}auth-06-partner-items.png` });
step('partner joined: own empty diary, shared item catalog');

// The invite works once.
const reuse = await fetch(`${BASE}/api/auth/register`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'third@example.com', password: 'yet another passphrase', inviteCode: new URL(inviteLink).searchParams.get('invite') }),
});
assert.equal(reuse.status, 403, `a used invite must be refused with 403, got ${reuse.status}`);
step(`a used invite is refused (${reuse.status})`);

// ── 4. Sign out and back in ────────────────────────────────────────────────────────────────
await menu(p, 'Sign out');
await p.getByRole('heading', { name: 'Sign in' }).waitFor();
await signIn(p, PARTNER);
await p.getByRole('link', { name: 'Items' }).click();
await p.getByText(ITEM).first().waitFor();
step('partner signed out and in again');

await menu(page, 'Sign out');
await page.getByRole('heading', { name: 'Sign in' }).waitFor();
// Wrong password is rejected with a visible message (the 401 is expected, not a page error).
await page.getByLabel('Email').fill(OWNER.email);
await page.getByLabel('Password').fill('definitely wrong');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByRole('alert').waitFor();
await signIn(page, OWNER);
await page.getByRole('region', { name: 'Breakfast' }).getByText(ITEM).waitFor();
step('owner: wrong password rejected, correct one signs in, diary intact');

await browser.close();
// Chromium itself logs every 401 as a console error. Two are inherent to signing in and expected:
// the app's "who am I?" probe before anyone is signed in (/api/me) and the wrong-password attempt.
const expected = /Failed to load resource: the server responded with a status of 401 .*\/api\/(me|auth\/login)\)$/;
const all = lists.flat();
console.log(`ignored ${all.filter((m) => expected.test(m)).length} expected 401 log line(s) for /api/me and /api/auth/login`);
finish(all.filter((m) => !expected.test(m)));

async function cookieHeader(ctx) {
  return (await ctx.cookies(BASE)).map((c) => `${c.name}=${c.value}`).join('; ');
}
