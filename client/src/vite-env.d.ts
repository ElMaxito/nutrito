/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Currency prefilled for new items (3-letter code), default EUR. */
  readonly VITE_DEFAULT_CURRENCY?: string;
  /** Optional default runtime mode for static-only deploys ('local' | 'demo' | 'remote'). */
  readonly VITE_DEFAULT_MODE?: string;
  /** When 'true', renders the Showcase landing page at '/'. */
  readonly VITE_SHOWCASE_LANDING?: string;
}
