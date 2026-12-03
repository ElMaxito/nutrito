import { HttpError, type Env, type User } from './env';

// Three ways to know who is calling, picked from the configuration:
//   1. Cloudflare Access (CF_ACCESS_* set) – Access signs a JWT on every request.
//   2. Disabled (AUTH_DISABLED=true)       – one local user, for development.
//   3. Built-in (default)                  – email + password, signed session
//                                            cookie, personal API tokens.
// Everything is WebCrypto, no dependencies.

export function authMode(env: Env): User['mode'] {
  const hasDomain = !!env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const hasAud = !!env.CF_ACCESS_AUD?.trim();
  if (hasDomain !== hasAud) {
    throw new HttpError(
      500,
      'Cloudflare Access is partially configured: set both CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD.',
      'auth_misconfigured',
    );
  }
  if (hasDomain && hasAud) return 'access';
  return env.AUTH_DISABLED === 'true' ? 'disabled' : 'builtin';
}

// ---------------------------------------------------------------- encoding helpers

const enc = new TextEncoder();
const b64urlDecode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64urlEncode = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Compares without bailing out at the first differing byte. */
function safeEqual(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export const randomToken = (bytes: number) => b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256Hex = async (text: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));

// ---------------------------------------------------------------- Cloudflare Access
// Verified ourselves so that requests which bypass Access (e.g. an unprotected
// *.workers.dev URL) are rejected.
// https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/

interface Jwk extends JsonWebKey {
  kid: string;
}

const CERTS_TTL = 3600_000;
const CERTS_MIN_REFETCH = 60_000;
let certs: { domain: string; keys: Jwk[]; fetchedAt: number } | null = null;

/** Cached for an hour. `force` (unknown key id) refetches at most once a minute, so garbage tokens can't hammer Cloudflare. */
async function getKeys(domain: string, force = false): Promise<Jwk[]> {
  const age = certs?.domain === domain ? Date.now() - certs.fetchedAt : Infinity;
  if (certs && age < (force ? CERTS_MIN_REFETCH : CERTS_TTL)) return certs.keys;
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new HttpError(503, 'Could not load Cloudflare Access certificates');
  const body = (await res.json()) as { keys: Jwk[] };
  certs = { domain, keys: body.keys, fetchedAt: Date.now() };
  return body.keys;
}

interface AccessClaims {
  aud: string | string[]; exp: number; nbf?: number; iss: string; email?: string; sub: string; common_name?: string;
}

function parseJwt(token: string) {
  try {
    const [h, p, s] = token.split('.');
    if (!h || !p || !s) throw new Error('segments');
    const json = (x: string) => JSON.parse(new TextDecoder().decode(b64urlDecode(x)));
    const header = json(h) as { kid: string; alg: string };
    const payload = json(p) as AccessClaims;
    if (typeof header !== 'object' || !header || typeof payload !== 'object' || !payload) throw new Error('shape');
    return { header, payload, signature: b64urlDecode(s), signed: enc.encode(`${h}.${p}`) };
  } catch {
    throw new HttpError(401, 'Malformed access token');
  }
}

async function verifyAccess(token: string, domain: string, aud: string) {
  const { header, payload, signature, signed } = parseJwt(token);
  if (header.alg !== 'RS256') throw new HttpError(401, 'Unexpected token algorithm');

  let jwk = (await getKeys(domain)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await getKeys(domain, true)).find((k) => k.kid === header.kid); // keys rotated
  if (!jwk) throw new HttpError(401, 'Unknown signing key');

  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, signed))) {
    throw new HttpError(401, 'Invalid token signature');
  }

  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(aud)) throw new HttpError(401, 'Token is for a different application');
  if (typeof payload.exp !== 'number' || payload.exp < now - 30 || (payload.nbf && payload.nbf > now + 30)) {
    throw new HttpError(401, 'Session expired', 'expired');
  }
  if (payload.iss !== `https://${domain}`) throw new HttpError(401, 'Unexpected token issuer');
  return payload;
}

function readCookie(header: string | null, name: string) {
  return header?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
}

async function authenticateAccess(request: Request, env: Env, domain: string): Promise<User> {
  const token = request.headers.get('Cf-Access-Jwt-Assertion') ?? readCookie(request.headers.get('Cookie'), 'CF_Authorization');
  if (!token) throw new HttpError(401, 'Not signed in', 'signin');
  const claims = await verifyAccess(token, domain, env.CF_ACCESS_AUD!);
  const email = (claims.email ?? '').toLowerCase();
  if (email) return { id: email, email, mode: 'access' };
  // Service tokens (agents, scripts) carry no email.
  const owner = env.SERVICE_TOKEN_OWNER?.trim().toLowerCase();
  // viaToken: not a browser session, so no CSRF checks apply.
  if (owner) return { id: owner, email: owner, mode: 'access', viaToken: true };
  return { id: `service:${claims.common_name || claims.sub}`, email: '', mode: 'access', viaToken: true };
}

// ---------------------------------------------------------------- passwords

// 100 000 is the most iterations Workers' WebCrypto allows for PBKDF2.
const PBKDF2_ITERATIONS = 100_000;

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

/** `pbkdf2:<iterations>:<salt>:<hash>` – the parameters travel with the hash, so they can be raised later. */
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2:${PBKDF2_ITERATIONS}:${b64urlEncode(salt)}:${b64urlEncode(hash)}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iterations, salt, hash] = stored.split(':');
  const n = Number(iterations);
  if (scheme !== 'pbkdf2' || !salt || !hash || !Number.isInteger(n) || n < 1 || n > PBKDF2_ITERATIONS) return false;
  try {
    return safeEqual(await derive(password, b64urlDecode(salt), n), b64urlDecode(hash));
  } catch {
    return false;
  }
}

export function checkEmail(value: unknown) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address');
  return email;
}

export function checkPassword(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    throw new HttpError(400, 'Password must be 8–128 characters');
  }
  return value;
}

// ---------------------------------------------------------------- session cookies

const COOKIE = 'nutrito_session';
const SESSION_TTL = 30 * 86_400; // seconds

const secrets = new WeakMap<D1Database, Promise<string>>();

/**
 * Signing key for session cookies: `SESSION_SECRET` if set, otherwise a random
 * one generated on first use and stored in the database. INSERT OR IGNORE +
 * re-SELECT makes concurrent cold starts agree on one value.
 */
export function getSessionSecret(env: Env): Promise<string> {
  if (env.SESSION_SECRET) return Promise.resolve(env.SESSION_SECRET);
  let secret = secrets.get(env.DB);
  if (!secret) {
    secret = (async () => {
      const read = () => env.DB.prepare(`SELECT value FROM meta WHERE key = 'session_secret'`).first<{ value: string }>();
      const existing = await read();
      if (existing) return existing.value;
      await env.DB.prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('session_secret', ?)`).bind(randomToken(32)).run();
      return (await read())!.value;
    })().catch((e) => {
      secrets.delete(env.DB);
      throw e;
    });
    secrets.set(env.DB, secret);
  }
  return secret;
}

const hmacKey = async (env: Env) =>
  crypto.subtle.importKey('raw', enc.encode(await getSessionSecret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

const cookie = (request: Request, value: string, maxAge: number) =>
  `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

const passwordVersion = async (passwordHash: string) => (await sha256Hex(passwordHash)).slice(0, 16);

/** `Set-Cookie` value that signs `userId` in, bound to the current password hash so password changes revoke older sessions. */
export async function sessionCookie(request: Request, env: Env, userId: string, passwordHash: string) {
  const pv = await passwordVersion(passwordHash);
  const payload = b64urlEncode(enc.encode(JSON.stringify({ uid: userId, pv, exp: Math.floor(Date.now() / 1000) + SESSION_TTL })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(payload));
  return cookie(request, `${payload}.${b64urlEncode(sig)}`, SESSION_TTL);
}

export const clearSessionCookie = (request: Request) => cookie(request, '', 0);

/** The user id, password version & expiry inside a valid, unexpired session cookie, else null. */
async function readSession(request: Request, env: Env): Promise<{ uid: string; pv: string; exp: number } | null> {
  const value = readCookie(request.headers.get('Cookie'), COOKIE);
  const [payload, sig] = value?.split('.') ?? [];
  if (!payload || !sig) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmacKey(env), b64urlDecode(sig), enc.encode(payload)))) return null;
    const { uid, pv, exp } = JSON.parse(new TextDecoder().decode(b64urlDecode(payload)));
    return typeof uid === 'string' && typeof pv === 'string' && typeof exp === 'number' && exp > Date.now() / 1000
      ? { uid, pv, exp }
      : null;
  } catch {
    return null;
  }
}

/** Sliding session renewal: returns a fresh 30-day Set-Cookie when less than half the TTL remains. */
export async function maybeRefreshSessionCookie(request: Request, env: Env, user: User): Promise<string | null> {
  if (user.mode !== 'builtin' || user.viaToken) return null;
  const session = await readSession(request, env);
  if (!session || session.uid !== user.id) return null;
  const remaining = session.exp - Math.floor(Date.now() / 1000);
  if (remaining >= SESSION_TTL / 2) return null;
  const row = await env.DB.prepare(`SELECT password_hash FROM users WHERE id = ?`).bind(user.id).first<{ password_hash: string }>();
  if (!row || !safeEqual(enc.encode(session.pv), enc.encode(await passwordVersion(row.password_hash)))) return null;
  return sessionCookie(request, env, user.id, row.password_hash);
}

// ---------------------------------------------------------------- built-in authentication

type UserRow = { id: string; email: string; role: 'owner' | 'member' };

const builtinUser = (row: UserRow, viaToken = false): User => ({
  id: row.id, email: row.email, mode: 'builtin', role: row.role, ...(viaToken ? { viaToken } : {}),
});

async function authenticateBuiltin(request: Request, env: Env): Promise<User> {
  const bearer = request.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (bearer) {
    // A bad token is an error, never a fall-through to the cookie.
    const row = await env.DB.prepare(
      `SELECT t.id AS tokenId, u.id, u.email, u.role FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?`,
    )
      .bind(await sha256Hex(bearer))
      .first<UserRow & { tokenId: string }>();
    if (!row) throw new HttpError(401, 'Invalid API token');
    const now = Date.now();
    await env.DB.prepare(`UPDATE api_tokens SET last_used_at = ?1 WHERE id = ?2 AND (last_used_at IS NULL OR last_used_at < ?1 - 60000)`)
      .bind(now, row.tokenId)
      .run()
      .catch(() => undefined); // bookkeeping only
    return builtinUser(row, true);
  }

  const session = await readSession(request, env);
  // Looked up on every request: deleting a user or changing their password ends older sessions at once.
  const row =
    session &&
    (await env.DB.prepare(`SELECT id, email, role, password_hash FROM users WHERE id = ?`)
      .bind(session.uid)
      .first<UserRow & { password_hash: string }>());
  if (!row || !safeEqual(enc.encode(session.pv), enc.encode(await passwordVersion(row.password_hash)))) {
    throw new HttpError(401, 'Not signed in', 'signin');
  }
  return builtinUser(row);
}

// ---------------------------------------------------------------- entry point

export async function authenticate(request: Request, env: Env): Promise<User> {
  switch (authMode(env)) {
    case 'access':
      return authenticateAccess(request, env, env.CF_ACCESS_TEAM_DOMAIN!.replace(/^https?:\/\//, '').replace(/\/+$/, ''));
    case 'disabled':
      return { id: 'local', email: 'local@nutrito', mode: 'disabled' };
    default:
      return authenticateBuiltin(request, env);
  }
}
