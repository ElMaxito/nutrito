/**
 * Runtime storage mode for the client:
 * - 'remote': normal Cloudflare Worker + D1 backend (/api/*)
 * - 'local':  local-first browser IndexedDB store (no account, no server)
 * - 'demo':   ephemeral in-memory 2g/kg high-protein vegan showcase dataset
 */
export type RuntimeMode = 'remote' | 'local' | 'demo';

const MODE_KEY = 'nutrito:runtime_mode:v1';

const defaultBuildMode = (): RuntimeMode => {
  const raw = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_DEFAULT_MODE;
  if (raw === 'local' || raw === 'demo') return raw;
  return 'remote';
};

let overrideMode: RuntimeMode | null = null;
// Once a tab or iframe starts in demo mode (?mode=demo), keep it in demo mode
// across client-side tab switches (wouter <Link> drops query params).
let stickyDemo = false;

export function getRuntimeMode(): RuntimeMode {
  if (overrideMode) return overrideMode;
  if (typeof window === 'undefined') return defaultBuildMode();

  const params = new URLSearchParams(window.location.search);
  const q = params.get('mode');
  if (q === 'demo' || params.get('demo') === '1') {
    stickyDemo = true;
    return 'demo';
  }
  if (q === 'local') {
    stickyDemo = false;
    try {
      localStorage.setItem(MODE_KEY, 'local');
    } catch {
      /* ignore */
    }
    return 'local';
  }
  if (q === 'remote') {
    stickyDemo = false;
    try {
      localStorage.removeItem(MODE_KEY);
    } catch {
      /* ignore */
    }
    return 'remote';
  }
  if (stickyDemo) return 'demo';

  const built = defaultBuildMode();
  if (built !== 'remote') return built;

  try {
    if (localStorage.getItem(MODE_KEY) === 'local') return 'local';
  } catch {
    /* ignore */
  }
  return 'remote';
}

export function isOfflineEngineMode(mode: RuntimeMode = getRuntimeMode()): mode is 'local' | 'demo' {
  return mode === 'local' || mode === 'demo';
}

/** Switch between local-first and remote mode (for tests or explicit user action). */
export function setRuntimeModeOverride(mode: RuntimeMode | null) {
  overrideMode = mode;
}

export function persistLocalMode(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(MODE_KEY, 'local');
    else localStorage.removeItem(MODE_KEY);
  } catch {
    /* ignore */
  }
}
