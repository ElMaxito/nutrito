import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { authenticate, authMode } from '../auth';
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

  it.each(['x', 'a.b', 'a.b.c', '!!!.###.$$$', `${btoa('null')}.${btoa('null')}.c2ln`])('answers 401, not 500, to the malformed token %s', async (token) => {
    await expect(authenticate(req(token), env)).rejects.toMatchObject({ status: 401, message: 'Malformed access token' });
  });

  it('refetches the certificates for an unknown key id at most once a minute', async () => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const fresh = (await import('../auth')).authenticate;
      const unknown = await sign(claims(), 'rotated');
      for (let i = 0; i < 3; i++) await expect(fresh(req(unknown), env)).rejects.toMatchObject({ status: 401 });
      expect(fetch).toHaveBeenCalledTimes(1); // the initial load; no forced refetch right after it

      vi.setSystemTime(Date.now() + 61_000);
      await expect(fresh(req(unknown), env)).rejects.toMatchObject({ status: 401 });
      expect(fetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('only runs without sign-in when explicitly disabled, and fails closed when Access is half configured', async () => {
    const bare = { DB: env.DB } as Env;
    expect(authMode(bare)).toBe('builtin');
    await expect(authenticate(req(), bare)).rejects.toMatchObject({ status: 401, code: 'signin' });
    await expect(authenticate(req(), { ...bare, AUTH_DISABLED: 'true' })).resolves.toMatchObject({ id: 'local', mode: 'disabled' });
    expect(authMode({ ...bare, AUTH_DISABLED: 'true', CF_ACCESS_TEAM_DOMAIN: DOMAIN, CF_ACCESS_AUD: AUD })).toBe('access');
    expect(() => authMode({ ...bare, CF_ACCESS_TEAM_DOMAIN: DOMAIN })).toThrow(/partially configured/i);
    expect(() => authMode({ ...bare, CF_ACCESS_AUD: AUD })).toThrow(/partially configured/i);
    await expect(authenticate(req(await sign(claims({ exp: undefined }))), env)).rejects.toMatchObject({ status: 401 });
  });
});
