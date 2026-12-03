# Roadmap

**Goal:** a food tracker anyone can run for free in minutes, that works great on a phone, that people
*and* agents can use, and that makes it easy to find meals that are affordable, high in protein and
fiber, plant-based and low in CO₂ – without ever telling anyone what to eat. Tracking stays neutral;
extra information is always opt-in.

## Principles

1. **Free to run.** Everything fits Cloudflare's free tier. No paid APIs in the core.
2. **You own your data.** Self-hosted by default, JSON export/import, no analytics.
3. **Mobile first, installable.** Home-screen app, camera barcode scanning. Offline caching is deliberately
   left out until there is a clear need and an update strategy.
4. **Agent-ready.** Every action the app can do is a documented HTTP call.
5. **Informative, not preachy.** Cost, CO₂e and origin sit next to macros and are never enforced.

## Done

- Cloudflare **Workers + Static Assets + D1**, one Worker for the app and the API; tables create themselves.
- **Deploy to Cloudflare** button: fork, database and deployment in one click, zero configuration.
- **Built-in accounts:** first-run owner setup, household invite links, personal API tokens, password change;
  optional **Cloudflare Access** mode with JWT verification.
- Security hardening: CSP and friends, CSRF protection, signed `HttpOnly` sessions.
- **JSON export and backup import**, item deletion, regional neutrality (currency, units).
- **MIT** licence, GitHub Actions CI, contributor and security docs, browser end-to-end tests.

## Next

| Phase | What | Key pieces |
| --- | --- | --- |
| **1. Polish** | Smoother first week | German/English UI. Passkey or e-mail-link sign-in as an alternative to passwords. Optional rate limiting built into the Worker. |
| **2. Smarter data** | Better products for free | Scanning pulls vegan status (`ingredients_analysis_tags`), origin/manufacturing place and Green-Score/CO₂e (Agribalyse via Open Food Facts) into the item's `tags` field (already in the schema). Generic foods from **USDA FoodData Central** (public domain) so fresh produce needs no barcode. |
| **3. Sustainability layer** | CO₂e and origin next to cost | Per-entry and per-day CO₂e in the summary (opt-in). Regional/seasonal hints from a small community-maintained JSON. Metrics that combine goals: *protein per currency unit*, *protein per kg CO₂e*. |
| **4. Shared recipes** | Affordable, high-macro recipes | Recipes live in the repository as reviewed JSON/YAML (versioned, free hosting, pull requests = moderation) and are built into a static catalog. Each recipe is computed per serving: macros, cost from regional prices, CO₂e, diet flags. Filters like "≥35 g protein, ≤2 €, vegan, low CO₂". |
| **5. Agents** | Use Nutrito from any assistant | An **MCP server** on Cloudflare (same Worker) with tools like `log_food`, `get_day`, `search_foods`, `suggest_meals(goal, budget, max_co2)`, plus an OpenAPI spec for plain HTTP. |

## Decisions and risks

- **Data licences:** Open Food Facts is ODbL (share-alike) – keep OFF-derived data attributed. Agribalyse is open
  (Etalab). Check any other dataset (e.g. national food tables) before use; many aren't open.
- **CO₂ numbers are estimates:** show ranges and sources, never false precision.
- **Health data is sensitive:** self-hosting is the privacy story. A large multi-user public instance would need
  per-user catalogs, rate limits and a privacy policy.
- **Scaling beyond free:** personal and family instances fit the free tier; a big shared instance may need Workers Paid.
