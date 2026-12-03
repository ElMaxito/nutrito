import { handle } from './api';
import type { Env } from './env';

// Cloudflare Worker entrypoint: /api/* is served by the router (D1), everything
// else comes from the static assets (the built SPA, see wrangler.jsonc).
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api' || pathname.startsWith('/api/')) return handle(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
