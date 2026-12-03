// Static-only Cloudflare Worker for mounting the Nutrito showcase + local-first
// PWA under a subpath (e.g. maxito.net/nutrito). Intentionally has NO D1 binding
// so public visitors can never touch a personal database.

interface ShowcaseEnv {
  ASSETS: Fetcher;
}

const PREFIX = '/nutrito';

export default {
  async fetch(request: Request, env: ShowcaseEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === PREFIX) {
      url.pathname = `${PREFIX}/`;
      return Response.redirect(url.toString(), 308);
    }
    if (url.pathname.startsWith(`${PREFIX}/`)) {
      const stripped = new URL(request.url);
      stripped.pathname = url.pathname.slice(PREFIX.length) || '/';
      return env.ASSETS.fetch(new Request(stripped, request));
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<ShowcaseEnv>;
