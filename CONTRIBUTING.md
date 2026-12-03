# Contributing to Nutrito

Thanks for helping! Nutrito is a small, mobile-first food diary that anyone can host for free on
Cloudflare. Bug reports, fixes, docs and well-scoped features are welcome.

## Principles

- **Simple and reliable beats clever.** A feature has to clearly pay off for someone who logs
  their meals every day. If it adds moving parts, it needs a good reason.
- **Mobile first.** Design for a 390×844 phone and one-handed use, then make sure it also works on a desktop.
- **No runtime bloat.** No analytics, no tracking, no paid third-party services in the core.
  Keep dependencies few and the main bundle small.
- **You own your data.** Everything must stay exportable, and old exports must keep importing.
- **Informative, not preachy.** Cost, CO₂e or origin information is opt-in and never enforced.

## Setup

You need Node 22.12 or newer.

```bash
npm install
npm run dev:api   # builds, then serves app + API + a local D1 on http://localhost:8788 (no sign-in)
npm run dev       # optional: Vite with hot reload on :5173, proxies /api to :8788
```

Run `npm run dev:api` first if you use `npm run dev`. Local data lives in `.wrangler/` (git-ignored);
delete that folder to start over.

## Before you open a pull request

```bash
npm run check     # type-check the client and the server
npm test          # unit tests (Vitest)
npm run build     # production build
npm run e2e       # browser flows, needs a fresh database (see below)
```

CI runs `check`, `test`, `build` and `npm audit` on every pull request. The end-to-end suite is
not part of CI because it needs a browser; please run it locally for UI or API changes.

### End-to-end tests

They drive a real Chromium (Playwright) against a real `wrangler dev` server. The scripts find
Chromium via `CHROMIUM_PATH`, Playwright's own download (`npx playwright install chromium`) or an
installed Google Chrome.

```bash
# 1. Seeded demo data, sign-in disabled (diary, previous meals, tab switching)
rm -rf .wrangler/state
npm run dev:api                 # in one terminal
npm run e2e                     # in another

# 2. Built-in accounts: setup, export/delete/restore, invites, sign-in (port 8789, fresh database)
rm -rf .wrangler/e2e-auth
npx wrangler dev --port 8789 --persist-to .wrangler/e2e-auth      # in one terminal
npm run e2e:auth                                                  # in another
```

Every script fails on console errors, uncaught exceptions, CSP violations and failed requests.
Screenshots end up in `scripts/e2e/shots/` (git-ignored). `npm run e2e:shots` regenerates the
README screenshots in `docs/screenshots/` on a fresh database.

## Code conventions

- TypeScript everywhere, strict. Client in `client/`, Worker (API) in `server/`.
- **Effects must not return values.** Write `useEffect(() => { el.scrollTo(0, 0); })` with braces –
  `scrollTo()` returns a Promise in newer browsers and React would call it as cleanup.
  `client/src/test/effects.test.ts` enforces this.
- Nutrition math lives in `client/src/lib/nutrition.ts`; day keys are **local** `YYYY-MM-DD`
  (`client/src/lib/dates.ts`) – never derive a day with `toISOString()`.
- Pages are deliberately not lazy-loaded (tab switches must never wait for code).
- No service worker / offline caching: it caused stale-version bugs. Don't reintroduce it without an update strategy.
- New endpoint? Add it in `server/api.ts`, validate input in `server/validate.ts`, add a test in
  `server/test/`, and document it in `docs/DEPLOY.md`.

## Pull requests

- Branch from `main`, keep PRs focused, use a clear title in the imperative ("Add …", "Fix …").
- Explain *why*, link the issue (`Closes #123`) and add screenshots for UI changes.
- Add or update tests for behaviour changes.
- By contributing you agree that your work is released under the [MIT License](LICENSE).

## Security

Please do not report vulnerabilities in public issues – see [SECURITY.md](SECURITY.md).
