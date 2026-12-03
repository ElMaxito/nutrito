# Deploying Nutrito on Cloudflare

Everything runs on Cloudflare's free tier, in a single Worker:

| Piece | Cloudflare product |
| --- | --- |
| Web app (the built files in `dist/`) | **Workers Static Assets** |
| API (`/api/*`, see `server/worker.ts`) | **Worker** (the same one that serves the assets) |
| Database | **D1** (SQLite) – tables are created automatically on first use, nothing to migrate |
| Sign-in | **Built-in** email + password (zero config), or **Zero Trust → Access** |

`/api/*` runs the router in `server/`; everything else is the single-page app
(`wrangler.jsonc`, `not_found_handling: single-page-application`). **No environment variable is required.**

## 1. One-click deploy (recommended)

1. Click **Deploy to Cloudflare** in the [README](../README.md). Sign in to (or create) a free Cloudflare account.
2. Cloudflare copies the repository to your GitHub account, creates the D1 database `nutrito` and deploys the Worker.
   (`wrangler.jsonc` deliberately has no `database_id`, which is what lets the button provision one.)
3. In Cloudflare, open **Workers & Pages → `nutrito` → Domains** and make sure the **Worker URL** (`nutrito.<your-subdomain>.workers.dev`) toggle is enabled — or add a custom domain under **Custom Domains and Routes**.
4. Open your new URL. **The first visitor creates the owner account** – do it right away; sign-ups are closed afterwards.
5. Account menu → **Household & Account** → **Create invite link** and send it to your partner. The link works once,
   for 7 days. They get their own private diary; the food catalog is shared.
6. Optional: click **Enable Access →** right below the Worker URL on the *Domains* tab to put the whole app behind **Cloudflare Zero Trust Access** (free for up to 50 users, see section 5), and install the app to your Home Screen.

Every push to your fork's production branch redeploys.

## 2. Deploy from the command line

```bash
git clone https://github.com/ElMaxito/nutrito.git && cd nutrito
npm install
npx wrangler login
npx wrangler d1 create nutrito          # prints a database_id
```

Copy `wrangler.jsonc` to `wrangler.local.jsonc` (git-ignored) and add the id to the D1 binding:

```jsonc
"d1_databases": [{ "binding": "DB", "database_name": "nutrito", "database_id": "<the id from above>" }]
```

```bash
npm run build
npx wrangler deploy -c wrangler.local.jsonc
```

(With the untouched `wrangler.jsonc`, `npm run deploy` builds and deploys and lets Wrangler create the database.)
Set the optional secret below with `npx wrangler secret put SESSION_SECRET -c wrangler.local.jsonc`.

## 3. Sign-in

Nutrito picks the mode from the Worker variables:

| Variables set | Mode |
| --- | --- |
| `CF_ACCESS_TEAM_DOMAIN` **and** `CF_ACCESS_AUD` | Cloudflare Access (section 5) |
| `AUTH_DISABLED` = `true` | No sign-in, one shared user – **local development only** |
| nothing | **Built-in sign-in** (default) |

### Built-in sign-in

- **Owner** – created by the first visitor. Only the owner can create invite links.
- **Invite links** – single-use, valid 7 days. Each member has a private diary, meals, goal and weights.
- **API tokens** – account menu → *Household & Account* → *API tokens* (section 6).
- **Change password** – same dialog.

Passwords are PBKDF2-SHA256 hashes; sessions are 30-day signed `HttpOnly` cookies. Details in [SECURITY.md](../SECURITY.md).

### Optional: `SESSION_SECRET`

The cookie-signing key is generated on first use and stored in the database. To manage it yourself, set a
Worker **secret** named `SESSION_SECRET` (for example `openssl rand -base64 48`). Changing it signs everyone out.

### Recommended for public URLs: rate-limit sign-in

The Worker does not throttle sign-in attempts itself. In the Cloudflare dashboard open your zone →
**Security → WAF → Rate limiting rules** and add a rule for requests whose **URI Path starts with `/api/auth/`**,
for example 10 requests per minute per IP address with action *Block*. (This needs the Worker on a custom domain
in your zone.) Alternatively use Cloudflare Access.

## 4. Backups

Account menu → **Export my data** downloads everything you own as JSON (diary, meals, weights, goal and the
product catalog). Account menu → **Import backup** restores such a file; importing is idempotent, so running it twice
is safe. The same data works with `GET /api/export` and `POST /api/import`.

## 5. Optional: Cloudflare Access instead of built-in sign-in

Use Access to put an identity provider (Google, GitHub, one-time PIN, SSO …) in front of Nutrito. Zero Trust is free
for up to 50 users, but Cloudflare asks for a payment method when you first enable it.

Zero Trust → **Access → Applications → Add an application → Self-hosted**

- Application domain: your custom domain (recommended) **and** `<worker>.<account>.workers.dev`, so the default URL is protected too.
- Policy: *Allow* → Include → *Emails* → your address(es).
- **Bypass the PWA files.** Browsers fetch the manifest and icons without credentials, so installing the
  app to the Home Screen fails behind a login page. Add a second application (or policy) with action **Bypass**
  for the paths `/manifest.webmanifest`, `/32.png`, `/64.png`, `/128.png`, `/256.png`, `/512.png`.
- Copy the application's **Audience (AUD) tag** (application → Overview). Your **team domain** is under
  Zero Trust → Settings → Custom Pages (`<team>.cloudflareaccess.com`).

Worker → **Settings → Variables and Secrets**:

| Name | Value |
| --- | --- |
| `CF_ACCESS_TEAM_DOMAIN` | `<team>.cloudflareaccess.com` |
| `CF_ACCESS_AUD` | the AUD tag |
| `SERVICE_TOKEN_OWNER` | optional: your email, so Access service tokens act on your data |

Redeploy. The API verifies the Access JWT on every request (signature, audience, issuer, expiry), so a request that
somehow bypasses Access is rejected too.

## 6. Calling the HTTP API

With built-in sign-in, create a **personal API token** (*Household & Account → API tokens*; it is shown only once) and send it as a Bearer token:

```bash
export NUTRITO=https://nutrito.<your-subdomain>.workers.dev
export TOKEN=ntr_…

curl -H "Authorization: Bearer $TOKEN" "$NUTRITO/api/entries?from=2026-01-01&to=2026-01-31"
curl -H "Authorization: Bearer $TOKEN" "$NUTRITO/api/export" > nutrito-backup.json
```

A token acts as the account that created it. It cannot manage invites, tokens or the password. Writes need
`Content-Type: application/json`. Browser sessions (cookies) are also rejected when a write comes from another
origin (CSRF protection); Bearer tokens are not affected.

With Cloudflare Access, create a **Service Auth** token (Zero Trust → Access → Service Auth), add a policy with
action *Service Auth* for it, set `SERVICE_TOKEN_OWNER` and send the `CF-Access-Client-Id` and
`CF-Access-Client-Secret` headers.

### Remote MCP Server (`/mcp`)

Every deployment exposes a Streamable HTTP **MCP (Model Context Protocol)** server at `POST /mcp` using the same
Bearer token (or Cloudflare Access service token) authentication:

```json
{
  "mcpServers": {
    "nutrito": {
      "url": "https://nutrito.<your-subdomain>.workers.dev/mcp",
      "headers": {
        "Authorization": "Bearer ntr_..."
      }
    }
  }
}
```

Exposed tools: `get_day_summary`, `search_foods`, `list_meals`, `log_food`, `log_meal`, `add_food`, `get_progress`, `log_weight`.
Each token acts only on its own user's diary, goals, and weight log while sharing the household food catalog and shared meals.

### Endpoints

All paths are below `/api`. Timestamps are milliseconds, days are local `YYYY-MM-DD`, and nutrition values are per 100 g.
`GET /api/export` shows the exact shapes.

| Method & path | Purpose |
| --- | --- |
| `GET /me` | who am I |
| `GET /auth/status` | sign-in mode and whether an owner exists (public) |
| `POST /auth/setup` | create the owner account – first visitor only (public) |
| `POST /auth/login`, `POST /auth/logout` | sign in / out with a session cookie |
| `POST /auth/register` | join with an invite code (public) |
| `GET/POST /auth/invites`, `DELETE /auth/invites/:code` | household invites (owner, session only) |
| `POST /auth/password` | change password (session only) |
| `GET/POST /auth/tokens`, `DELETE /auth/tokens/:id` | personal API tokens (session only) |
| `GET /entries?from=…&to=…` | diary entries (inclusive range) |
| `POST /entries` `{ entries: [...] }` | create or update entries (client-generated ids, idempotent) |
| `DELETE /entries?ids=a,b` | delete entries |
| `GET /recent` | recently used foods with the last amount |
| `GET /foods` | the shared product catalog |
| `PUT /foods/:id` | create or update an item (`:id` is the barcode or any unique id) |
| `DELETE /foods/:id` | delete an item and its price history; diary entries keep their own nutrition and price |
| `GET /foods/:id/prices` | price history of an item |
| `GET /meals`, `PUT/DELETE /meals/:id` | saved meals |
| `GET/PUT /goal` | daily goals |
| `GET /weights`, `PUT/DELETE /weights/:id` | weight log |
| `GET /export` | all your data as JSON |
| `POST /import` | bulk import (same shapes as the export) |

### A note on the shared catalog

`foods` is a **shared household catalog**: every member of the household sees the same items and **any member
can edit or delete them**. Diary entries, meals, goals and weights belong to one account. Only invite people you trust.

## 7. Local development

```bash
npm install
npm run dev:api   # builds, then serves app + API + a local D1 on http://localhost:8788
npm run dev       # optional: Vite with hot reload on :5173, proxies /api to :8788
npm test          # unit tests
npm run e2e       # browser flows against dev:api, see CONTRIBUTING.md
npm run check     # type-check client and server
```

`dev:api` runs with `AUTH_DISABLED=true` and keeps data in `.wrangler/`. To try the real sign-in locally, run
`npx wrangler dev` without that variable. Optional settings are documented in [`.env.example`](../.env.example).
