# Deploying Nutrito on Cloudflare

Everything runs on Cloudflare's free tier:

| Piece | Cloudflare product |
| --- | --- |
| Web app (static files in `dist/`) | **Workers Static Assets** |
| API (`/api/*`, see `server/worker.ts`) | **Worker** (same one that serves the assets) |
| Database | **D1** (SQLite) – tables are created automatically on first use |
| Login | **Built-in** email + password (zero config), or **Zero Trust → Access** (free for up to 50 users) |

One Worker serves both: `/api/*` runs the router in `server/`, everything else is the
built SPA (`wrangler.jsonc`, `not_found_handling: single-page-application`).

## 1. Deploy

`wrangler.jsonc` deliberately has **no `database_id`**, so Cloudflare's *Deploy to Cloudflare*
flow creates the D1 database `nutrito` for you. No migrations to run.

**Connect the repository (recommended):** Dashboard → **Workers & Pages → Create → Import a repository**,
pick this repo.

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Environment variable (optional): `NODE_VERSION` = `22`

Every push to the production branch deploys.

**From the CLI** (personal deploy with an existing database): copy `wrangler.jsonc` to
`wrangler.local.jsonc` (git-ignored), add your `database_id` under `d1_databases`, then
`npx wrangler deploy -c wrangler.local.jsonc` (after `npm run build`). With the default
config, `npm run deploy` builds and deploys.

## 2. Sign-in

Nutrito picks the sign-in method from the Worker variables:

| Variables set | Mode |
| --- | --- |
| `CF_ACCESS_TEAM_DOMAIN` **and** `CF_ACCESS_AUD` | Cloudflare Access (below) |
| `AUTH_DISABLED` = `true` | No sign-in, one shared user (local development only) |
| nothing | **Built-in sign-in** |

### Built-in sign-in (default, nothing to configure)

Open the deployed URL: the **first visitor creates the owner account** (so do that right
after deploying). Sign-ups are then closed. Account menu → **Household & Account**:

- **Invite links** – single-use, valid 7 days; the invitee gets a private diary of their
  own, the food catalog is shared. Only the owner can invite.
- **API tokens** – for scripts and agents: `curl -H "Authorization: Bearer ntr_…" https://<your-app>/api/entries?from=2026-01-01`.
  A token acts as the account that created it (it can't manage invites, tokens or the password).
- **Change password**.

Passwords are stored as PBKDF2-SHA256 hashes; sessions are 30-day signed `HttpOnly` cookies.
The signing key is generated on first use and kept in the database; set a `SESSION_SECRET`
secret to manage it yourself (changing it signs everyone out).

### Cloudflare Access (optional)

Use this to put an identity provider (Google, GitHub, SSO …) in front of Nutrito.


Zero Trust → **Access → Applications → Add an application → Self-hosted**

- Application domain: your custom domain (recommended), plus `<worker>.<account>.workers.dev`
  so the default URL is protected too.
- Policy: *Allow* → Include → *Emails* → your address(es).
- After saving, copy the **Application Audience (AUD) Tag** (application → Overview).
- Your **team domain** is shown under Zero Trust → Settings → Custom Pages
  (`<team>.cloudflareaccess.com`).

Worker → **Settings → Variables and Secrets**:

| Name | Value |
| --- | --- |
| `CF_ACCESS_TEAM_DOMAIN` | `<team>.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | the AUD tag |

Redeploy. The API verifies the Access JWT on every request (signature, audience,
issuer, expiry), so a request that somehow bypasses Access is rejected too.

> Without Access you can set `AUTH_DISABLED` = `true` instead. Everything then
> belongs to one user and **anyone who can reach the URL can read and change it** –
> only do this for a local or otherwise private deployment.

## 3. Import a backup

Account menu → **Import backup**, then pick a file from **Export my data**. The backup contains your
diary, meals, weights, goal and the product catalog; importing is safe to repeat. The same data can be
sent to `POST /api/import` (same shapes as `GET /api/export`).

## Letting an agent or script use the API

With built-in sign-in, create an API token (see above). With Cloudflare Access, use a service token:

1. Zero Trust → Access → **Service Auth → Service Tokens → Create** – note the
   Client ID and Secret.
2. In the Access application, add a policy with action **Service Auth** that
   includes that service token.
3. Set `SERVICE_TOKEN_OWNER` = your email in the Worker variables so the token acts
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
| `/api/auth/*` | built-in sign-in: `status`, `setup`, `login`, `logout`, `register`, `invites`, `password`, `tokens` |
| `GET /api/entries?from=YYYY-MM-DD&to=YYYY-MM-DD` | diary entries (inclusive range) |
| `POST /api/entries` `{ entries: [...] }` | create/update entries (client-generated ids, idempotent) |
| `DELETE /api/entries?ids=a,b` | delete entries |
| `GET /api/recent` | recently used foods with last amount |
| `GET /api/foods`, `PUT/DELETE /api/foods/:barcode` | shared product catalog (nutrition per 100 g); deleting also drops the price history, diary entries keep their own values |
| `GET /api/foods/:barcode/prices` | price history |
| `GET /api/meals`, `PUT/DELETE /api/meals/:id` | saved meals |
| `GET/PUT /api/goal` | daily goals |
| `GET /api/weights`, `PUT/DELETE /api/weights/:id` | weight log |
| `GET /api/export` | all your data as JSON (including the product catalog) |
| `POST /api/import` | bulk import (same shapes as export) |

Writes (`POST`/`PUT`/`DELETE`) need `Content-Type: application/json`. Browser sessions (cookies) are
also rejected when the request comes from another origin (CSRF protection); API tokens are not affected.

## Local development

```bash
npm install
npm run dev:api   # builds, then serves app + API + a local D1 on http://localhost:8788
npm run dev       # optional: Vite with hot reload on :5173, proxies /api to :8788
npm test          # unit tests (nutrition math, dates, auth verification)
npm run e2e       # browser flows against dev:api (fresh .wrangler/state)
npm run check     # type-check app and server
```

Local mode runs with `AUTH_DISABLED=true` and stores data in `.wrangler/`.
