/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

const root = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(root, 'client');

// Shown in the header so you can see which build the phone is running:
// package version + commit (Cloudflare builds set WORKERS_CI_COMMIT_SHA / CF_PAGES_COMMIT_SHA, locally we ask git).
const { version } = JSON.parse(readFileSync(path.resolve(root, 'package.json'), 'utf8'));
const label = version.split('.').slice(0, 2).join('.'); // v2.0 instead of v2.0.0
const commit = (process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA)?.slice(0, 7)
  ?? (() => { try { return execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim(); } catch { return 'dev'; } })();

const publicUrl = (process.env.VITE_PUBLIC_URL || '').replace(/\/$/, '');

function ogMetaPlugin() {
  return {
    name: 'nutrito-og-meta',
    transformIndexHtml(html: string) {
      if (!publicUrl) return html;
      const imageUrl = `${publicUrl}/og-nutrito.jpg?v=1`;
      const pageUrl = `${publicUrl}/`;
      const title = 'Nutrito — Deine Ernährung, dein Körper, dein Wissen';
      const desc = 'Verfolge Kalorien, Makros, Ballaststoffe und Essensausgaben in Sekunden auf dem Handy. Dauerhaft kostenlos, ohne Werbung, Open Source.';
      const tags = [
        `<link rel="canonical" href="${pageUrl}" />`,
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="Nutrito" />`,
        `<meta property="og:url" content="${pageUrl}" />`,
        `<meta property="og:title" content="${title}" />`,
        `<meta property="og:description" content="${desc}" />`,
        `<meta property="og:image" content="${imageUrl}" />`,
        `<meta property="og:image:secure_url" content="${imageUrl}" />`,
        `<meta property="og:image:type" content="image/jpeg" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta property="og:image:alt" content="Nutrito — Kostenloser Mahlzeiten-, Makro- und Kostentracker" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:title" content="${title}" />`,
        `<meta name="twitter:description" content="${desc}" />`,
        `<meta name="twitter:image" content="${imageUrl}" />`,
      ].join('\n    ');
      return html
        .replace('<title>Nutrito</title>', `<title>${title}</title>\n    ${tags}`)
        .replace(
          '<meta name="description" content="Track calories, macros and what your food costs." />',
          `<meta name="description" content="${desc}" />`,
        );
    },
  };
}

export default defineConfig({
  root: clientRoot,
  define: { __APP_VERSION__: JSON.stringify(`v${label} · ${commit}`) },
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), ogMetaPlugin()],
  resolve: {
    alias: { '@': path.resolve(clientRoot, 'src') },
  },
  server: {
    // `npm run dev:api` serves the Worker + local D1 on 8788.
    proxy: { '/api': 'http://127.0.0.1:8788' },
  },
  build: {
    outDir: path.resolve(root, process.env.VITE_OUT_DIR || 'dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    root,
    environment: 'node',
    include: ['client/src/**/*.test.ts', 'server/**/*.test.ts'],
  },
});
