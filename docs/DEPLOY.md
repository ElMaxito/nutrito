# Deploying Nutrito on Cloudflare

Everything runs on Cloudflare's free tier:

| Piece | Cloudflare product |
| --- | --- |
| Web app (static files) | **Pages** |
| API (`/api/*`, see `functions/` and `server/`) | **Pages Functions** |
| Database | **D1** (SQLite) – tables are created automatically on first use |
| Login | **Zero Trust → Access** (free for up to 50 users) |

## Two backends, picked automatically

On start-up the app calls `/api/me`:

- **Cloudflare** (this guide): the Pages Functions answer → data lives in D1, login via Cloudflare Access.
- **Firebase fallback**: no API on the host (e.g. the existing **Vercel** deployment, `vercel.json`)
  → the app talks to the original Firestore collections directly and signs in with Google.
  Same UI, same data format as the previous version, nothing to configure.

So pushing to `main` keeps the Vercel + Firebase deployment working, and connecting the
same repository to Cloudflare Pages gives you the Cloudflare version. When you have moved
over (step 5), the Vercel project can be removed.

## 1. Create the database

Dashboard → **Storage & Databases → D1 → Create database**, name it `nutrito`.
(CLI: `npx wrangler d1 create nutrito`.) No migrations to run.

## 2. Connect the repository

Dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pick this repo.

- Framework preset: **None**
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable (optional): `NODE_VERSION` = `22`

Every push to the production branch deploys; other branches get preview URLs.

## 3. Bind the database

Pages project → **Settings → Bindings → Add → D1 database**

- Variable name: `DB`
- Database: `nutrito`

Add it for **Production** and **Preview**, then redeploy (Deployments → ⋯ → Retry).

## 4. Put it behind Cloudflare Access

Zero Trust → **Access → Applications → Add an application → Self-hosted**

- Application domain: your custom domain (recommended), plus `<project>.pages.dev`
  and `*.<project>.pages.dev` so preview URLs are protected too.
- Policy: *Allow* → Include → *Emails* → your address(es).
- After saving, copy the **Application Audience (AUD) Tag** (application → Overview).
- Your **team domain** is shown under Zero Trust → Settings → Custom Pages
  (`<team>.cloudflareaccess.com`).

Pages project → **Settings → Variables and Secrets** (Production and Preview):

| Name | Value |
| --- | --- |
| `CF_ACCESS_TEAM_DOMAIN` | `<team>.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | the AUD tag |

Redeploy. The API verifies the Access JWT on every request (signature, audience,
issuer, expiry), so a request that somehow bypasses Access is rejected too.

> Without Access you can set `AUTH_DISABLED` = `true` instead. Everything then
> belongs to one user and **anyone who can reach the URL can read and change it** –
> only do this for a local or otherwise private deployment.

## 5. Bring over your Firebase data (one time)

Open the app → account menu (top right) → **Import from Firebase** → sign in with
the Google account you used before. Diary, meals, items, goals and weight are
copied; running it twice does not create duplicates.

If Google sign-in fails with `auth/unauthorized-domain`, add the app's domain in the
Firebase console → Authentication → Settings → Authorized domains.

## Letting an agent or script use the API

1. Zero Trust → Access → **Service Auth → Service Tokens → Create** – note the
   Client ID and Secret.
2. In the Access application, add a policy with action **Service Auth** that
   includes that service token.
3. Set `SERVICE_TOKEN_OWNER` = your email in the Pages variables so the token acts
   on your data (otherwise it gets its own empty account).
4. Call the API with the headers `CF-Access-Client-Id` and `CF-Access-Client-Secret`:

```bash
curl -H "CF-Access-Client-Id: $ID" -H "CF-Access-Client-Secret: $SECRET" \
  "https://nutrito.example.com/api/entries?from=2026-09-01&to=2026-09-30"
```

### API overview

| Method & path | Purpose |
| --- | --- |
| `GET /api/me` | who am I |
| `GET /api/entries?from=YYYY-MM-DD&to=YYYY-MM-DD` | diary entries (inclusive range) |
| `POST /api/entries` `{ entries: [...] }` | create/update entries (client-generated ids, idempotent) |
| `DELETE /api/entries?ids=a,b` | delete entries |
| `GET /api/recent` | recently used foods with last amount |
| `GET /api/foods`, `PUT /api/foods/:barcode` | shared product catalog (nutrition per 100 g) |
| `GET /api/foods/:barcode/prices` | price history |
| `GET /api/meals`, `PUT/DELETE /api/meals/:id` | saved meals |
| `GET/PUT /api/goal` | daily goals |
| `GET /api/weights`, `PUT/DELETE /api/weights/:id` | weight log |
| `GET /api/export` | all your data as JSON |
| `POST /api/import` | bulk import (same shapes as export) |

## Local development

```bash
npm install
npm run dev:api   # builds, then serves app + API + a local D1 on http://localhost:8788
npm run dev       # optional: Vite with hot reload on :5173, proxies /api to :8788
npm test          # unit tests (nutrition math, dates, auth verification, Firestore mapping)
npm run e2e       # browser flows against dev:api (fresh .wrangler/state)
npm run check     # type-check app and server
```

Local mode runs with `AUTH_DISABLED=true` and stores data in `.wrangler/`.
