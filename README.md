# Nutrito

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/ElMaxito/nutrito)

**A free-for-life meal & calorie tracker that also tracks your food spend, if you want.**
Fast, mobile-first, open source (MIT), no ads, no paywalled barcode scanner — and your data stays yours.

**Try it right now:** [maxito.net/nutrito](https://maxito.net/nutrito) (works right in your browser with no account, or deploy your own free cloud copy below).

<p align="center">
  <img src="docs/screenshots/diary.png" alt="Diary with macro tiles, calorie arc and meals" width="260">
  &nbsp;
  <img src="docs/screenshots/progress.png" alt="Progress charts and averages" width="260">
  &nbsp;
  <img src="docs/screenshots/meals.png" alt="Saved meals" width="260">
</p>

## Why Nutrito?

Most calorie trackers lock basic features like barcode scanning behind monthly subscriptions — and almost none tell you what your meals actually cost. Nutrito keeps it simple:

- **Free for life** – MIT open source, no ads, no subscriptions. Use it locally on your phone with zero account, or self-host for €0/month on Cloudflare's free tier.
- **Calories, macros & food budget together** – enter a product's package price once; every portion and meal is priced automatically, with price history and daily spend trends.
- **Fast phone-first logging** – instant search, barcode scanner + Open Food Facts, saved meals, and one-tap recent foods.
- **English & German (EN / DE)** – auto-detects browser language with an instant switcher in the menu.
- **Household sharing** – invite your partner or family with a single-use link: private diaries, shared foods and saved meals.
- **AI-ready out of the box (MCP)** – built-in remote MCP server at `/mcp` so Claude, ChatGPT, Cursor, or your own agents can log meals, check your day, or add foods using a personal token.
- **Your data** – one-tap full JSON export & restore anytime.

## Deploy your own for free (2 minutes)

Click **Deploy to Cloudflare** above, or see [docs/DEPLOY.md](docs/DEPLOY.md). Cloudflare copies the repo into your account, creates a D1 SQLite database and deploys one Worker — all on the **free tier**, with **nothing to configure**.

1. In Cloudflare, open your deployed Worker → **Domains** and make sure the **Worker URL** (`*.workers.dev`) toggle is switched on (or add a custom domain).
2. Open your new URL. The **first visitor creates the owner account** (do this right away; sign-ups close afterwards).
3. Optional: invite your partner or family with a single-use **invite link** under *Household & account*, or click **Enable Access →** under your Worker URL to add Cloudflare Zero Trust in front of it for free.
4. Add the app to your phone's Home Screen.

## Connect an AI agent (MCP)

Every self-hosted Nutrito instance includes a **Remote MCP Server** at `https://<your-nutrito-url>/mcp` (Streamable HTTP, JSON-RPC 2.0).

1. Open **Account menu → Household & account → API tokens** and create a token (starts with `ntr_...`).
2. Add it to Claude, Cursor, or any MCP-compatible client:

```json
{
  "mcpServers": {
    "nutrito": {
      "url": "https://<your-nutrito-url>/mcp",
      "headers": {
        "Authorization": "Bearer ntr_your_token_here"
      }
    }
  }
}
```

**Available MCP tools:** `get_day_summary`, `search_foods`, `list_meals`, `log_food`, `log_meal`, `add_food`, `get_progress`, `log_weight`.

Prefer plain HTTP? The full REST API at `/api/*` uses the exact same Bearer token (see [docs/DEPLOY.md](docs/DEPLOY.md)).

## Stack

React 18 + TypeScript + Vite + Tailwind (`client/`), one Cloudflare Worker with Static Assets (`server/`), and D1 SQLite. Zero third-party backends or services.

## Development

```bash
npm install
npm run dev:api   # app + API + MCP + local database on http://localhost:8788 (sign-in disabled locally)
npm run check && npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow and [CLAUDE.md](CLAUDE.md) for an architecture tour.

## Privacy & Open Food Facts

Food and weight logs are personal health data. Nutrito has **no analytics, no telemetry, and no third-party scripts**. The only external call the app makes is looking up a barcode or search term on [Open Food Facts](https://world.openfoodfacts.org) (ODbL 1.0 / DbCL 1.0). See [SECURITY.md](SECURITY.md) for security details.

## License

[MIT](LICENSE) © 2026 Nutrito contributors
