# Nutrito – developer and agent guide

Mobile-first food diary (calories, macros, fiber, **cost**) built for self-hosting on Cloudflare's free tier.
**Simple and reliable beats clever**: push back on complexity that doesn't clearly pay off for someone who
logs the same meals every week. The diary look (summary card with macro tiles + calorie arc, meal sections
with food rows) is liked – keep it. See `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `docs/DEPLOY.md`, `docs/ROADMAP.md`.

## Architecture

One Cloudflare Worker serves everything (`wrangler.jsonc`):

- **Static assets** – the Vite build in `dist/`, as a single-page app. `/api` and `/api/*` run the Worker first.
- **API** – `server/worker.ts` → `server/api.ts` (router + handlers) → **D1**. `server/schema.ts` creates the
  tables on first request (no migration step). `server/validate.ts` validates every body.
- **Auth** – `server/auth.ts`. Modes: *built-in* (default; email + password, first visitor = owner, invite links,
  personal `ntr_…` API tokens, signed `HttpOnly` cookie sessions), *Cloudflare Access* (`CF_ACCESS_TEAM_DOMAIN` + `CF_ACCESS_AUD`;
  JWT verified on every request) and *disabled* (`AUTH_DISABLED=true`, local development only).
- **Data model** – diary entries, meals, goal and weights belong to a user; the `foods` catalog is **shared** by the
  household (any member can edit/delete). Diary entries keep their own snapshot of nutrition and price, so deleting an
  item never changes history. Timestamps are **milliseconds**; day keys are local `YYYY-MM-DD`.

When you add an endpoint: handler in `server/api.ts`, validation in `server/validate.ts`, a test in `server/test/`, and a row in the table in `docs/DEPLOY.md`.

## Code map (`client/src`)

- `data/` – types (`types.ts`), API calls per resource, `dayView.ts` (group entries by meal)
- `lib/nutrition.ts` – **all** nutrition and cost math. Food nutrition is **per 100 g**; cost = package `price.amount × grams / totalWeight`
- `lib/dates.ts` – **local** day keys. Never use `toISOString()` for days (UTC shifts the day)
- `lib/liveStore.ts` – small cache: one request per key, localStorage mirror for an instant start, optimistic `mutate()`/`setLive()`, refetch on focus
- `lib/auth.tsx` – asks `/api/me`, remembers the last user, drives the sign-in page
- `lib/currency.ts` – default currency (`VITE_DEFAULT_CURRENCY`, then remembered per device)
- `hooks/data.ts` (reads), `hooks/useDiaryActions.ts` (all diary writes + toasts with Undo)
- `components/diary/*` summary, meal sections, entry editor, previous meals; `components/food/*` picker, form, barcode scanner (lazy `barcode-detector`, zxing WASM via `lib/barcode.ts`)
- `pages/*` – diary, progress (recharts), meals, items, import, login

## Commands

```bash
npm install
npm run dev:api    # build + app + API + local D1 (AUTH_DISABLED) on http://localhost:8788
npm run dev        # Vite HMR on :5173, proxies /api to :8788
npm run check      # tsc for client, server and server tests
npm test           # vitest (nutrition, dates, search, auth, API, effects guard)
npm run build
npm run e2e        # Playwright against :8788 – needs a FRESH db: rm -rf .wrangler/state, restart dev:api
npm run e2e:auth   # built-in accounts against `wrangler dev --port 8789 --persist-to .wrangler/e2e-auth` (fresh db)
npm run e2e:shots  # regenerates docs/screenshots/ (fresh db)
```

CI (`.github/workflows/ci.yml`) runs `npm ci`, `check`, `test`, `build` and `npm audit --omit=dev --audit-level=high`.

## Testing

- **Unit tests** (`client/src/test`, `server/test`) run in Vitest. `server/test/d1.ts` provides an in-memory D1 so API and auth are tested end to end without a server.
- **E2E** (`scripts/e2e`) drives a real Chromium against real `wrangler dev`: `seed` → `flows` → `previous-meals` → `tab-switch`
  (with `AUTH_DISABLED`), and `auth-and-backup` (first-run setup, item add/delete, JSON export + restore, invites, partner account, sign-in) without it.
  `lib.mjs` finds Chromium (`CHROMIUM_PATH`, Playwright's download, or installed Chrome) and fails every script on console errors,
  page errors, CSP violations or failed requests. Screenshots land in `scripts/e2e/shots/` (git-ignored); look at them for mobile layout checks (390×844).
- Before claiming a fix for something seen only on a phone, **reproduce it** in Playwright (emulate the browser behaviour) and ask for the exact error text; the error screen shows it.

## Invariants (don't repeat these mistakes)

1. **Effects must not return values.** `useEffect(() => el.scrollTo(0, 0))` returned a Promise in newer browsers; React called it as cleanup and every tab switch crashed.
   Always use braces: `useEffect(() => { el.scrollTo(0, 0); })`. `client/src/test/effects.test.ts` enforces it.
2. **No service worker.** An offline-caching worker caused stale-version errors on installed apps. Don't add offline caching without a clear need and an update strategy.
3. **Pages are not lazy-loaded** on purpose (tab switches never download code). Only rarely used heavy code is split: the barcode scanner (+ WASM).
   A lazy chunk missing after a deploy triggers one automatic reload (`client/src/main.tsx`).
4. **Security headers live in `client/public/_headers` (app files) and `server/api.ts` (API responses)** (CSP allows only `'self'` and the Open Food Facts API). New external hosts need a CSP change *and* a reason.
5. **Cookie-authenticated writes** must be same-origin and `application/json`; Bearer tokens skip that check. Session-only routes (invites, tokens, password) reject tokens.
6. **No telemetry, no analytics, no third-party scripts.**

## Direction

See `docs/ROADMAP.md`: Open Food Facts vegan/CO₂e/origin tags (`FoodItem.tags` is reserved for them), generic foods, shared recipes, an MCP server for agents.
