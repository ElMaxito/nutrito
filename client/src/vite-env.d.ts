/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** Currency prefilled for new items (3-letter code), default EUR. */
  readonly VITE_DEFAULT_CURRENCY?: string;
}
