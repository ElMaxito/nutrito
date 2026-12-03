# Nutrito as a free, open food tracker – one-page plan

**Goal:** a food tracker anyone can run for free in minutes, that works great on a
phone, that people *and* agents can use, and that makes it easy to find meals that are
affordable, high in protein and fiber, plant-based and low-CO₂ – without ever telling
anyone what they may eat. Tracking stays neutral; the extra information is always opt-in.

## Principles
1. **Free to run.** Everything fits Cloudflare's free tier (Workers/Pages: 100k requests/day,
   D1: 5 GB, Access: 50 users). No paid APIs in the core.
2. **You own your data.** Self-hosted by default, JSON export/import, no analytics.
3. **Mobile first, installable.** Home-screen app, camera barcode scanning (full offline mode is optional later – it adds update complexity).
4. **Agent-ready.** Every action the app can do is a documented HTTP call.
5. **Informative, not preachy.** Cost, CO₂e and origin are shown next to macros, never enforced.

## Where it stands (done in this branch)
Cloudflare Pages + Functions + D1, Cloudflare Access login with JWT verification,
service-token access for agents, self-creating schema, export/import, Firebase migration,
home-screen app, tests. Deploy = connect the GitHub repo to Pages, add one D1 binding and two variables.

## Hosting and naming plan (decided)

- **Name:** the repo stays `nutrito-client` for now. Later it will be renamed to `nutrito` once the
  product grows beyond the diary (vegan recipes, videos, content that adapts to what you eat and
  which diets you follow).
- **Infra:** everything moves to Cloudflare before the open-source release (Pages, Functions, D1,
  Access). Firebase stays only as the migration source and the current Vercel fallback.
- **Two ways to use it, one codebase:**
  1. **Own your data:** anyone deploys their own copy with a free Cloudflare account. Their data
     stays in their own D1 database, and they can export it at any time.
  2. **Hosted by the project:** a zero-setup version at nutrito.* for people who don't want a
     Cloudflare account. It is **vegan-only** content and options, because the project represents a
     sustainable, ethical lifestyle.
- **Licence:** MIT – anyone may use, modify and redistribute it, including commercially.
- **Before going public (not yet):** lock down Firestore/D1 access rules, scan git history for
  secrets, move the Firebase web config to environment variables, write a privacy note.

## Phases
| Phase | What | Key pieces |
| --- | --- | --- |
| **1. Open-source ready** (1–2 weeks) | Anyone can fork & deploy | Choose licence (**AGPL-3.0** keeps hosted forks open; MIT maximises reuse). German/English UI. GitHub Actions running `npm test`/`check`. Move from Pages Functions to **Workers + Static Assets** (same code) to get a **“Deploy to Cloudflare” button** that forks the repo and provisions D1 automatically. Pluggable auth: Access for private instances; passkeys/e-mail link for public ones. |
| **2. Smarter data** | Better products for free | Scanning pulls vegan status (`ingredients_analysis_tags`), origin/manufacturing place and Green-Score/CO₂e (Agribalyse via Open Food Facts) into the item’s `tags` field (already in the schema). Generic foods from **USDA FoodData Central** (public domain) so fresh produce needs no barcode. |
| **3. Sustainability layer** | CO₂e and origin next to cost | Per-entry and per-day CO₂e in the summary (opt-in). Regional/seasonal hints from a small community-maintained JSON (e.g. “avocado: air/sea freight to DE, try …”; “EU-made smoked tofu”). Metrics that combine goals: *protein per €*, *protein per kg CO₂e*. |
| **4. Shared meals** | Affordable, high-macro, vegan recipes | Recipes live in the repo as reviewed JSON/YAML (versioned, free hosting, PRs = moderation), built into a static catalog. Each recipe is computed per serving: macros, cost from regional prices, CO₂e, vegan flag. Filters like “≥35 g protein, ≤2 €, vegan, low CO₂”. Later: “publish my meal” opens a PR via the GitHub API; opt-in anonymous price sharing per region. |
| **5. Agents** | Use Nutrito from any assistant | An **MCP server** on Cloudflare (`McpAgent`, same Worker) with tools like `log_food`, `get_day`, `search_foods`, `suggest_meals(goal, budget, vegan, max_co2)`; OpenAPI spec for plain HTTP. Auth via Access service tokens or OAuth (Cloudflare’s `workers-oauth-provider`). |

## Decisions and risks
- **Data licences:** Open Food Facts is ODbL (share-alike) – keep OFF-derived data attributed and
  separate. Agribalyse is open (Etalab). Check any German dataset (e.g. BLS) before use; many aren’t open.
- **CO₂ numbers are estimates:** show ranges and sources, never false precision.
- **Health data is sensitive (GDPR special category):** self-hosting by default is the privacy
  story; a public multi-user instance needs per-user catalogs, rate limits and a privacy policy.
- **Scaling beyond free:** a shared public instance may outgrow the free tier (Workers Paid is $5/month);
  personal and family instances will not.

**First three steps:** pick the licence → Workers + Deploy button → OFF tags (vegan/origin/CO₂e) on scan.
