import { handle } from './api';
import type { Env } from './env';
import { handleMcp } from './mcp';

// Cloudflare Worker entrypoint: /api/* is served by the REST router, /mcp is
// the built-in Streamable HTTP MCP server for AI agents, and everything else
// comes from the static assets (the built SPA, see wrangler.jsonc).
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/mcp') return handleMcp(request, env);
    if (pathname === '/api' || pathname.startsWith('/api/')) return handle(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
