export interface Env {
  DB: D1Database;
  /** Static assets binding (the built SPA), see wrangler.jsonc. */
  ASSETS: Fetcher;
  /** e.g. "myteam.cloudflareaccess.com" – enables Cloudflare Access auth. */
  CF_ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's "Application Audience (AUD) Tag". */
  CF_ACCESS_AUD?: string;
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
  mode: 'access' | 'disabled';
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}
