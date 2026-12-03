import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { authenticate } from '../auth';
import type { Env } from '../env';

// Signs tokens with a throwaway RSA key and serves its public half as the
// Access certs endpoint, exercising the real verification path.

const DOMAIN = 'team.cloudflareaccess.com';
const AUD = 'aud-123';
let privateKey: CryptoKey;
let jwk: JsonWebKey & { kid: string };

const b64url = (data: ArrayBuffer | string) =>
  btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sign(payload: Record<string, unknown>, kid = 'k1') {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(sig)}`;
}

const now = () => Math.floor(Date.now() / 1000);
const claims = (over: Record<string, unknown> = {}) => ({
  aud: [AUD], iss: `https://${DOMAIN}`, exp: now() + 600, iat: now(), sub: 'user-1', email: 'Max@Example.com', ...over,
});
const env = { DB: {} as D1Database, CF_ACCESS_TEAM_DOMAIN: DOMAIN, CF_ACCESS_AUD: AUD } as Env;
const req = (token?: string, cookie = false) =>
  new Request('https://app.example/api/me', {
    headers: token ? (cookie ? { Cookie: `x=1; CF_Authorization=${token}` } : { 'Cf-Access-Jwt-Assertion': token }) : {},
  });

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  privateKey = pair.privateKey;
  jwk = { ...((await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey), kid: 'k1' };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ keys: [jwk] })));
});
afterEach(() => vi.clearAllMocks());

describe('Cloudflare Access authentication', () => {
  it('accepts a valid token from the header or the cookie', async () => {
    const token = await sign(claims());
    await expect(authenticate(req(token), env)).resolves.toMatchObject({ id: 'max@example.com', mode: 'access' });
    await expect(authenticate(req(token, true), env)).resolves.toMatchObject({ id: 'max@example.com' });
  });

  it('identifies service tokens (agents) and can map them to an owner', async () => {
    const token = await sign(claims({ email: undefined, sub: '', common_name: 'abc.access' }));
    await expect(authenticate(req(token), env)).resolves.toMatchObject({ id: 'service:abc.access' });
    await expect(authenticate(req(token), { ...env, SERVICE_TOKEN_OWNER: 'Max@Example.com' })).resolves.toMatchObject({
      id: 'max@example.com',
    });
  });

  it.each([
    ['no token', undefined],
    ['wrong audience', claims({ aud: ['other'] })],
    ['expired', claims({ exp: now() - 3600 })],
    ['wrong issuer', claims({ iss: 'https://evil.cloudflareaccess.com' })],
  ])('rejects %s', async (_, payload) => {
    const token = payload ? await sign(payload) : undefined;
    await expect(authenticate(req(token), env)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a tampered token', async () => {
    const [h, , s] = (await sign(claims())).split('.');
    const forged = `${h}.${b64url(JSON.stringify(claims({ email: 'admin@example.com' })))}.${s}`;
    await expect(authenticate(req(forged), env)).rejects.toMatchObject({ status: 401 });
  });

  it('refuses to run without configuration unless explicitly disabled', async () => {
    await expect(authenticate(req(), { DB: env.DB } as Env)).rejects.toMatchObject({ status: 500, code: 'auth_not_configured' });
    await expect(authenticate(req(), { DB: env.DB, AUTH_DISABLED: 'true' } as Env)).resolves.toMatchObject({ id: 'local' });
  });
});
