export interface Env {
  DB: D1Database;
  /** Static assets binding (the built SPA), see wrangler.jsonc. */
  ASSETS: Fetcher;
  /** e.g. "myteam.cloudflareaccess.com" – enables Cloudflare Access auth. */
  CF_ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's "Application Audience (AUD) Tag". */
  CF_ACCESS_AUD?: string;
  /**
   * Optional key for signing session cookies. Without it a random one is
   * generated on first use and kept in the database (`meta` table).
   */
  SESSION_SECRET?: string;
  /**
   * "true" disables authentication: everything belongs to one local user.
   * Only for local development or a deployment that is private by other means.
   */
  AUTH_DISABLED?: string;
  /**
   * Email whose data Access *service tokens* (scripts, agents) act on.
   * Without it, each service token gets its own separate data.
   */
  SERVICE_TOKEN_OWNER?: string;
}

export interface User {
  id: string;
  email: string;
  /** 'access' = Cloudflare Access, 'builtin' = email + password, 'disabled' = private single-user. */
  mode: 'access' | 'builtin' | 'disabled';
  /** Built-in mode only. */
  role?: 'owner' | 'member';
  /** Signed in with a personal API token (not a browser session). */
  viaToken?: boolean;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}
