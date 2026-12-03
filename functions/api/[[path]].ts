import { handle } from '../../server/api';
import type { Env } from '../../server/env';

// Cloudflare Pages Function: every /api/* request is served by the router.
export const onRequest: PagesFunction<Env> = ({ request, env }) => handle(request, env);
