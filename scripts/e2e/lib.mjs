// Shared helpers for the browser E2E scripts.
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

export const BASE = process.env.BASE_URL ?? 'http://localhost:8788';
export const SHOTS = fileURLToPath(new URL('./shots/', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

/** Chromium to drive: CHROMIUM_PATH, a preinstalled one, Playwright's own, or system Chrome. */
function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const candidates = [
    '/opt/pw-browsers/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  try {
    const own = chromium.executablePath(); // Playwright's download (npx playwright install chromium)
    if (own && existsSync(own)) return own;
  } catch {
    /* not installed */
  }
  return candidates.find((p) => existsSync(p));
}

export async function launch() {
  const executablePath = findChromium();
  return chromium.launch(executablePath ? { executablePath } : {});
}

export const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

/**
 * Collect everything that should never happen in a healthy page: console errors,
 * uncaught exceptions, CSP violations and failed same-origin requests.
 */
export function watch(page, label = 'page', base = BASE) {
  const problems = [];
  const origin = new URL(base).origin;
  page.on('console', (m) => {
    if (m.type() !== 'error' && !/content security policy/i.test(m.text())) return;
    problems.push(`${label} console.${m.type()}: ${m.text()} (${m.location().url || 'no url'})`);
  });
  page.on('pageerror', (e) => problems.push(`${label} pageerror: ${e}`));
  page.on('requestfailed', (r) => {
    if (r.url().startsWith(origin)) problems.push(`${label} requestfailed: ${r.url()} ${r.failure()?.errorText}`);
  });
  return problems;
}

export const step = (s) => console.log('•', s);

export function finish(problems) {
  console.log('\nproblems:', problems.length ? problems : 'none');
  if (problems.length) process.exitCode = 1;
}
