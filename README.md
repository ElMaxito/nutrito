# Nutrito

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/ElMaxito/nutrito)

**A fast, mobile-first food diary: calories, macros, fiber – and what your food costs.**
Open source, free to host, and your data stays yours.

<p align="center">
  <img src="docs/screenshots/diary.png" alt="Diary with macro tiles, calorie arc and meals" width="260">
  &nbsp;
  <img src="docs/screenshots/progress.png" alt="Progress charts and averages" width="260">
  &nbsp;
  <img src="docs/screenshots/meals.png" alt="Saved meals" width="260">
</p>

## Deploy your own in two minutes

Click the button above, or see [docs/DEPLOY.md](docs/DEPLOY.md). Cloudflare forks the repo into your
account, creates the D1 database and deploys one Worker – all on the **free tier**, with
**nothing to configure**.

1. Open the URL you get. The **first visitor creates the owner account** (do this right away).
2. Invite your partner or family with a single-use **invite link**: everyone gets a private diary and
   shares the food catalog.
3. Add it to your phone's Home Screen.

Scripts and AI agents can use the plain HTTP API with **personal API tokens**. If you prefer, put the
whole app behind **Cloudflare Access** (Google, GitHub, SSO …) instead of the built-in sign-in.

## Features

- **Diary at a glance** – daily macros vs. goals, calories remaining, fiber, sugar and cost; swipe or tap to change days.
- **Quick logging** – instant search as you type, recent foods with one-tap re-log at your usual amount, previous meals, saved meals.
- **Barcode scanner + Open Food Facts** – scan a package and fill in the nutrition values automatically.
- **Cost tracking** – enter the package price once; every portion is priced, and price changes are kept as history.
- **Progress** – 7/30/90-day calorie charts, averages vs. goals, logging streak, most eaten foods and where the money goes; goals and weight tracker.
- **Edit anything** – change amounts with a live preview, move entries between meals, delete with undo.
- **Your data** – export everything as JSON and restore it with the backup import.
- **Household sharing** – invite links give each person a private diary on one shared catalog.
- **For agents** – every action is a documented HTTP call, authenticated with personal API tokens.
- **Installable** – runs like an app from the Home Screen; the last diary shows instantly on start.

## Stack

React 18 + TypeScript + Vite + Tailwind (`client/`), one Cloudflare Worker with Static Assets
(`server/`), D1 (SQLite). No other services. See [docs/ROADMAP.md](docs/ROADMAP.md) for what's next.

## Development

```bash
npm install
npm run dev:api   # app + API + local database on http://localhost:8788 (sign-in disabled locally)
npm run check && npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow including the browser end-to-end tests, and
[CLAUDE.md](CLAUDE.md) for an architecture tour that works for humans and coding agents alike.

## Privacy and health data

Food and weight logs are personal health data. In Nutrito they live only in **your own Cloudflare D1
database**; the project has no analytics, no telemetry and no third-party scripts. The only external call
the app makes is the Open Food Facts lookup when you scan a barcode or search online. Keep your instance
private (invite-only, optionally behind Cloudflare Access) and see [SECURITY.md](SECURITY.md) for how it is protected.

## Open Food Facts

Product data comes from [Open Food Facts](https://world.openfoodfacts.org) (openfoodfacts.org), a free and
collaborative database. It is made available under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/), and individual
contents under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/).
Data you import keeps that attribution.

## License

[MIT](LICENSE) © 2026 Nutrito contributors
