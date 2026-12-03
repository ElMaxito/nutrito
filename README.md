# Nutrito

> **Last updated:** 2026-10-12 17:37 CEST

A fast, mobile-first food diary: calories, macros, fiber – and what your food
costs. Log from your own product catalog, by barcode, or from Open Food Facts;
save meals you eat often; see trends, goals and weight over time.

Runs entirely on Cloudflare's free tier (one Worker with Static Assets + D1). Sign in with the
built-in email + password accounts (first visitor becomes the owner, invite links for the
household, API tokens for scripts) or put it behind Cloudflare Access. See **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Features

- **Diary at a glance** – daily macros vs. goals, calories remaining, fiber,
  sugar and cost; swipe or tap to change days.
- **Quick logging** – instant search as you type, recent foods with one-tap
  re-log at the amount you used last time, saved meals, barcode scanner,
  Open Food Facts lookup, "copy previous day".
- **Edit anything** – change amounts with live preview, move entries between
  meals, delete with undo.
- **Cost tracking** – enter the package price once; every portion is priced.
- **Progress** – 7/30/90-day calories chart, averages vs. goals, logging
  streak, most eaten foods and where the money goes; goals and weight tracker.
- **Add to Home Screen** – runs like an app; your last diary data shows instantly on start.
- **Your data** – export everything as JSON; plain HTTP API for scripts and agents.

## Stack

React 18 + TypeScript + Vite + Tailwind (client, `client/`), a Cloudflare Worker
with Static Assets (`server/`), D1/SQLite. See [docs/ROADMAP.md](docs/ROADMAP.md)
for where this is going.

## Development

Working on this with Claude Code? Start with [CLAUDE.md](CLAUDE.md) – architecture, deployments, testing and lessons learned.


```bash
npm install
npm run dev:api   # app + API + local database on http://localhost:8788
npm test && npm run check
```

License: MIT.
