import { HttpError, type Env, type User } from './env';

// Cloudflare Access puts a signed JWT on every request that passed the
// Access policy. We verify it ourselves so that requests which bypass Access
// (e.g. an unprotected *.pages.dev preview URL) are rejected.
// https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/

interface Jwk extends JsonWebKey {
  kid: string;
}

let certs: { domain: string; keys: Jwk[]; fetchedAt: number } | null = null;

async function getKeys(domain: string, force = false): Promise<Jwk[]> {
  if (!force && certs && certs.domain === domain && Date.now() - certs.fetchedAt < 3600_000) return certs.keys;
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new HttpError(503, 'Could not load Cloudflare Access certificates');
  const body = (await res.json()) as { keys: Jwk[] };
  certs = { domain, keys: body.keys, fetchedAt: Date.now() };
  return body.keys;
}

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function verify(token: string, domain: string, aud: string) {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) throw new HttpError(401, 'Malformed access token');
  const header = json(h) as { kid: string; alg: string };
  const payload = json(p) as {
    aud: string | string[]; exp: number; nbf?: number; iss: string; email?: string; sub: string; common_name?: string;
  };
  if (header.alg !== 'RS256') throw new HttpError(401, 'Unexpected token algorithm');

  let jwk = (await getKeys(domain)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await getKeys(domain, true)).find((k) => k.kid === header.kid); // keys rotated
  if (!jwk) throw new HttpError(401, 'Unknown signing key');

  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new HttpError(401, 'Invalid token signature');

  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(aud)) throw new HttpError(401, 'Token is for a different application');
  if (payload.exp < now - 30 || (payload.nbf && payload.nbf > now + 30)) throw new HttpError(401, 'Session expired', 'expired');
  if (payload.iss !== `https://${domain}`) throw new HttpError(401, 'Unexpected token issuer');
  return payload;
}

function readCookie(header: string | null, name: string) {
  return header?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
}

export async function authenticate(request: Request, env: Env): Promise<User> {
  const domain = env.CF_ACCESS_TEAM_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (domain && env.CF_ACCESS_AUD) {
    const token = request.headers.get('Cf-Access-Jwt-Assertion') ?? readCookie(request.headers.get('Cookie'), 'CF_Authorization');
    if (!token) throw new HttpError(401, 'Not signed in', 'signin');
    const claims = await verify(token, domain, env.CF_ACCESS_AUD);
    const email = (claims.email ?? '').toLowerCase();
    if (email) return { id: email, email, mode: 'access' };
    // Service tokens (agents, scripts) carry no email.
    const owner = env.SERVICE_TOKEN_OWNER?.trim().toLowerCase();
    if (owner) return { id: owner, email: owner, mode: 'access' };
    return { id: `service:${claims.common_name || claims.sub}`, email: '', mode: 'access' };
  }
  if (env.AUTH_DISABLED === 'true') return { id: 'local', email: 'local@nutrito', mode: 'disabled' };
  throw new HttpError(
    500,
    'Authentication is not configured. Set CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD (Cloudflare Access), or AUTH_DISABLED=true for a private single-user setup.',
    'auth_not_configured',
  );
}
