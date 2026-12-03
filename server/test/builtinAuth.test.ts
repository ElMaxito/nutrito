import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from '../api';
import { hashPassword, verifyPassword } from '../auth';
import type { Env } from '../env';
import { createD1 } from './d1';

let env: Env;
beforeEach(() => {
  env = { DB: createD1() } as Env; // nothing configured = built-in sign-in
});

/** Minimal browser: remembers the session cookie between requests. */
function client(extraHeaders: Record<string, string> = {}) {
  let cookie = '';
  const call = async (method: string, path: string, body?: unknown, init: { cookie?: string; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { ...extraHeaders, ...init.headers };
    const sent = init.cookie ?? cookie;
    if (sent) headers.Cookie = sent;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await handle(
      new Request(`http://localhost${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
      env,
    );
    const setCookie = res.headers.get('Set-Cookie');
    if (setCookie && init.cookie === undefined) cookie = setCookie.split(';')[0].replace(/^[^=]+=$/, '');
    return { status: res.status, data: (await res.json()) as any, setCookie, cookie };
  };
  return { call, get cookie() { return cookie; } };
}

const CREDS = { email: 'Owner@Example.com', password: 'correct horse' };
const setup = (c = client()) => c.call('POST', '/api/auth/setup', CREDS).then((r) => ({ c, r }));

describe('passwords', () => {
  it('hashes with PBKDF2 and verifies in constant time', async () => {
    const hash = await hashPassword('hunter2hunter2');
    expect(hash).toMatch(/^pbkdf2:100000:[\w-]+:[\w-]+$/);
    expect(await hashPassword('hunter2hunter2')).not.toBe(hash); // random salt
    expect(await verifyPassword('hunter2hunter2', hash)).toBe(true);
    expect(await verifyPassword('hunter2hunter3', hash)).toBe(false);
    expect(await verifyPassword('hunter2hunter2', 'garbage')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2:999999999:AAAA:AAAA')).toBe(false);
  });
});

describe('first-run setup, login, logout', () => {
  it('reports the state before and after setup', async () => {
    const c = client();
    expect((await c.call('GET', '/api/auth/status')).data).toEqual({ mode: 'builtin', hasUsers: false });
    const { r } = await setup(c);
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ id: expect.any(String), email: 'owner@example.com', authMode: 'builtin', role: 'owner' });
    expect((await client().call('GET', '/api/auth/status')).data).toEqual({ mode: 'builtin', hasUsers: true });
  });

  it('closes setup after the first account', async () => {
    await setup();
    const again = await client().call('POST', '/api/auth/setup', { email: 'evil@example.com', password: 'password123' });
    expect(again.status).toBe(403);
    expect(again.data.code).toBe('already_setup');
  });

  it('lets only one of two simultaneous setups win', async () => {
    const results = await Promise.all([
      client().call('POST', '/api/auth/setup', { email: 'a@example.com', password: 'password123' }),
      client().call('POST', '/api/auth/setup', { email: 'b@example.com', password: 'password123' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
  });

  it('validates email and password', async () => {
    const c = client();
    expect((await c.call('POST', '/api/auth/setup', { email: 'nope', password: 'password123' })).status).toBe(400);
    expect((await c.call('POST', '/api/auth/setup', { email: 'a@example.com', password: 'short' })).status).toBe(400);
    expect((await c.call('POST', '/api/auth/setup', { email: 'a@example.com', password: 'x'.repeat(129) })).status).toBe(400);
  });

  it('sets a signed HttpOnly cookie that authenticates /api/me', async () => {
    const { c, r } = await setup();
    expect(r.setCookie).toMatch(/^nutrito_session=[\w-]+\.[\w-]+; HttpOnly; SameSite=Lax; Path=\/; Max-Age=2592000$/); // http: no Secure
    const me = await c.call('GET', '/api/me');
    expect(me.data).toMatchObject({ email: 'owner@example.com', authMode: 'builtin', role: 'owner' });
  });

  it('adds Secure on https', async () => {
    const res = await handle(
      new Request('https://app.example/api/auth/setup', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(CREDS),
      }),
      env,
    );
    expect(res.headers.get('Set-Cookie')).toContain('; Secure');
  });

  it('logs in with the right password and refuses the wrong one without leaking which part was wrong', async () => {
    await setup();
    const c = client();
    const ok = await c.call('POST', '/api/auth/login', { email: ' OWNER@example.com ', password: CREDS.password });
    expect(ok.status).toBe(200);
    expect(ok.setCookie).toContain('nutrito_session=');
    expect((await c.call('GET', '/api/me')).status).toBe(200);

    const wrongPassword = await client().call('POST', '/api/auth/login', { email: CREDS.email, password: 'wrong password' });
    const unknownEmail = await client().call('POST', '/api/auth/login', { email: 'nobody@example.com', password: CREDS.password });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.data).toEqual(wrongPassword.data);
    expect(wrongPassword.setCookie).toBeNull();
  });

  it('rejects requests without a session, and tampered or expired ones', async () => {
    const { c } = await setup();
    expect((await client().call('GET', '/api/me')).status).toBe(401);
    expect((await client().call('GET', '/api/entries?from=2026-01-01')).data.code).toBe('signin');

    const [payload, sig] = c.cookie.replace('nutrito_session=', '').split('.');
    const forgedPayload = btoa(JSON.stringify({ uid: 'someone-else', exp: 9_999_999_999 })).replace(/=+$/, '');
    expect((await c.call('GET', '/api/me', undefined, { cookie: `nutrito_session=${forgedPayload}.${sig}` })).status).toBe(401);
    expect((await c.call('GET', '/api/me', undefined, { cookie: `nutrito_session=${payload}.${sig.slice(0, -2)}AA` })).status).toBe(401);
    expect((await c.call('GET', '/api/me', undefined, { cookie: 'nutrito_session=garbage' })).status).toBe(401);

    // Properly signed but expired: reuse the server's own secret.
    const { uid, pv } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    const secret = ((await env.DB.prepare(`SELECT value FROM meta WHERE key = 'session_secret'`).first()) as { value: string }).value;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const body = btoa(JSON.stringify({ uid, pv, exp: Math.floor(Date.now() / 1000) - 10 })).replace(/=+$/, '');
    const signature = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect((await c.call('GET', '/api/me', undefined, { cookie: `nutrito_session=${body}.${signature}` })).status).toBe(401);
    // …while the same construction with a future expiry is accepted (the test itself is sound).
    const future = btoa(JSON.stringify({ uid, pv, exp: Math.floor(Date.now() / 1000) + 600 })).replace(/=+$/, '');
    const futureSig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(future)))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect((await c.call('GET', '/api/me', undefined, { cookie: `nutrito_session=${future}.${futureSig}` })).status).toBe(200);
  });

  it('ends the session of a user who is deleted', async () => {
    const { c } = await setup();
    await env.DB.prepare(`DELETE FROM users`).run();
    expect((await c.call('GET', '/api/me')).status).toBe(401);
  });

  it('logs out by expiring the cookie', async () => {
    const { c } = await setup();
    const out = await c.call('POST', '/api/auth/logout');
    expect(out.data).toEqual({ ok: true });
    expect(out.setCookie).toMatch(/^nutrito_session=; .*Max-Age=0/);
    expect((await c.call('GET', '/api/me')).status).toBe(401);
  });

  it('keeps one signing secret in the database', async () => {
    await setup();
    await setup(); // second attempt fails but must not replace the secret
    const rows = await env.DB.prepare(`SELECT value FROM meta WHERE key = 'session_secret'`).all();
    expect(rows.results).toHaveLength(1);
  });

  it('prefers SESSION_SECRET when set', async () => {
    env = { ...env, SESSION_SECRET: 'from-the-environment' } as Env;
    await setup();
    expect((await env.DB.prepare(`SELECT value FROM meta WHERE key = 'session_secret'`).first())).toBeNull();
  });

  it('is closed for the other modes', async () => {
    env = { ...env, AUTH_DISABLED: 'true' } as Env;
    expect((await client().call('POST', '/api/auth/setup', CREDS)).status).toBe(400);
    expect((await client().call('GET', '/api/auth/status')).data).toMatchObject({ mode: 'disabled' });
    expect((await client().call('GET', '/api/auth/invites')).status).toBe(400);
  });
});

describe('household invites', () => {
  const invite = async (owner: ReturnType<typeof client>) => (await owner.call('POST', '/api/auth/invites')).data.code as string;
  const join = (code: string, email = 'partner@example.com') =>
    client().call('POST', '/api/auth/register', { email, password: 'partner password', inviteCode: code });

  it('creates a 7-day invite, validates it, and burns it on use', async () => {
    const { c: owner } = await setup();
    const created = (await owner.call('POST', '/api/auth/invites')).data;
    expect(created.expiresAt - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    expect(created.code.length).toBeGreaterThanOrEqual(32);

    const status = (code: string) => client().call('GET', `/api/auth/status?invite=${code}`).then((r) => r.data.inviteValid);
    expect(await status(created.code)).toBe(true);
    expect(await status('nope')).toBe(false);

    const joined = await join(created.code);
    expect(joined.status).toBe(200);
    expect(joined.data).toMatchObject({ email: 'partner@example.com', role: 'member' });
    expect(await status(created.code)).toBe(false);
    expect((await join(created.code, 'third@example.com')).status).toBe(403);
    expect((await owner.call('GET', '/api/auth/invites')).data).toEqual([]);
  });

  it('lists and revokes unused invites', async () => {
    const { c: owner } = await setup();
    const code = await invite(owner);
    expect((await owner.call('GET', '/api/auth/invites')).data).toEqual([
      { code, expiresAt: expect.any(Number), createdBy: expect.any(String) },
    ]);
    await owner.call('DELETE', `/api/auth/invites/${code}`);
    expect((await owner.call('GET', '/api/auth/invites')).data).toEqual([]);
    expect((await join(code)).status).toBe(403);
  });

  it('refuses expired invites', async () => {
    const { c: owner } = await setup();
    const code = await invite(owner);
    await env.DB.prepare(`UPDATE invites SET expires_at = ? WHERE code = ?`).bind(Date.now() - 1, code).run();
    expect((await client().call('GET', `/api/auth/status?invite=${code}`)).data.inviteValid).toBe(false);
    expect((await join(code)).status).toBe(403);
  });

  it('does not burn the invite when the email is already taken', async () => {
    const { c: owner } = await setup();
    const code = await invite(owner);
    const clash = await join(code, 'owner@example.com');
    expect(clash.status).toBe(409);
    expect((await client().call('GET', `/api/auth/status?invite=${code}`)).data.inviteValid).toBe(true);
    expect((await join(code)).status).toBe(200);
  });

  it('lets only one of two simultaneous registrations use the invite', async () => {
    const { c: owner } = await setup();
    const code = await invite(owner);
    const results = await Promise.all([join(code, 'a@example.com'), join(code, 'b@example.com')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 403]);
  });

  it('is for the owner only, and members cannot invite', async () => {
    const { c: owner } = await setup();
    const member = (await join(await invite(owner))).data;
    const c = client();
    await c.call('POST', '/api/auth/login', { email: member.email, password: 'partner password' });
    expect((await c.call('POST', '/api/auth/invites')).status).toBe(403);
    expect((await c.call('GET', '/api/auth/invites')).status).toBe(403);
  });
});

describe('account', () => {
  it('changes the password after checking the current one', async () => {
    const { c } = await setup();
    const wrong = await c.call('POST', '/api/auth/password', { currentPassword: 'nope nope', newPassword: 'brand new password' });
    expect(wrong.status).toBe(403);
    expect((await c.call('POST', '/api/auth/password', { currentPassword: CREDS.password, newPassword: 'short' })).status).toBe(400);
    expect((await c.call('POST', '/api/auth/password', { currentPassword: CREDS.password, newPassword: 'brand new password' })).status).toBe(200);

    expect((await client().call('POST', '/api/auth/login', CREDS)).status).toBe(401);
    expect((await client().call('POST', '/api/auth/login', { email: CREDS.email, password: 'brand new password' })).status).toBe(200);
  });

  it('keeps diaries separate but shares the food catalog', async () => {
    const { c: owner } = await setup();
    const code = (await owner.call('POST', '/api/auth/invites')).data.code;
    const partner = client();
    await partner.call('POST', '/api/auth/register', { email: 'partner@example.com', password: 'partner password', inviteCode: code });

    const entry = {
      id: 'e1', day: '2026-03-01', mealType: 'lunch', position: 1,
      item: { foodId: 'f1', name: 'Oats', servingSize: 40, calories: 150 },
    };
    expect((await owner.call('POST', '/api/entries', { entries: [entry] })).status).toBe(200);
    expect((await owner.call('GET', '/api/entries?from=2026-03-01')).data).toHaveLength(1);
    expect((await partner.call('GET', '/api/entries?from=2026-03-01')).data).toEqual([]);

    const food = { barcode: 'f1', name: 'Oats', price: { amount: 2, currency: 'EUR' }, totalWeight: 500, servingSize: 40, nutrition: {} };
    expect((await owner.call('PUT', '/api/foods/f1', food)).status).toBe(200);
    expect((await partner.call('GET', '/api/foods')).data.map((f: any) => f.name)).toEqual(['Oats']);
  });

  it('revokes older sessions when the password changes while keeping the current session signed in', async () => {
    const { c } = await setup();
    const olderCookie = c.cookie;
    const changed = await c.call('POST', '/api/auth/password', { currentPassword: 'correct horse', newPassword: 'new battery staple' });
    expect(changed.status).toBe(200);
    expect(changed.setCookie).toMatch(/^nutrito_session=/);
    expect((await c.call('GET', '/api/me')).status).toBe(200);
    expect((await client().call('GET', '/api/me', undefined, { cookie: olderCookie })).status).toBe(401);
  });

  it('silently refreshes the 30-day session cookie on /api/me once <15 days remain', async () => {
    const start = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      const { c } = await setup();
      const originalCookie = c.cookie;

      // Fresh cookie (>15 days left): no Set-Cookie emitted.
      const day0 = await c.call('GET', '/api/me');
      expect(day0.status).toBe(200);
      expect(day0.setCookie).toBeNull();

      // Advance 16 days (<15 days left): /api/me silently issues a fresh 30-day cookie.
      vi.spyOn(Date, 'now').mockReturnValue(start + 16 * 86_400_000);
      const day16 = await c.call('GET', '/api/me');
      expect(day16.status).toBe(200);
      expect(day16.setCookie).toMatch(/^nutrito_session=/);
      expect(c.cookie).not.toBe(originalCookie);

      // Advance to day 40 (past the original 30-day expiry): refreshed cookie works, original expired.
      vi.spyOn(Date, 'now').mockReturnValue(start + 40 * 86_400_000);
      expect((await c.call('GET', '/api/me')).status).toBe(200);
      expect((await client().call('GET', '/api/me', undefined, { cookie: originalCookie })).status).toBe(401);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('personal API tokens', () => {
  it('authenticates a Bearer token, stores only its hash, and stops working when revoked', async () => {
    const { c } = await setup();
    const created = (await c.call('POST', '/api/auth/tokens', { name: 'agent' })).data;
    expect(created.token).toMatch(/^ntr_[\w-]{43}$/);

    const stored = await env.DB.prepare(`SELECT token_hash FROM api_tokens`).first<{ token_hash: string }>();
    expect(stored!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify((await c.call('GET', '/api/auth/tokens')).data)).not.toContain(created.token);
    expect((await c.call('GET', '/api/auth/tokens')).data[0]).toEqual({ id: created.id, name: 'agent', createdAt: expect.any(Number), lastUsedAt: null });

    const bearer = { headers: { Authorization: `Bearer ${created.token}` } };
    const script = client();
    const me = await script.call('GET', '/api/me', undefined, bearer);
    expect(me.data).toMatchObject({ email: 'owner@example.com', authMode: 'builtin', role: 'owner' });
    expect((await c.call('GET', '/api/auth/tokens')).data[0].lastUsedAt).toEqual(expect.any(Number));

    await c.call('DELETE', `/api/auth/tokens/${created.id}`);
    expect((await script.call('GET', '/api/me', undefined, bearer)).status).toBe(401);
  });

  it('rejects an unknown token even when a valid cookie is sent along', async () => {
    const { c } = await setup();
    const res = await c.call('GET', '/api/me', undefined, { headers: { Authorization: 'Bearer ntr_unknown' } });
    expect(res.status).toBe(401);
  });

  it('cannot manage accounts with a token, and cannot touch other people’s tokens', async () => {
    const { c: owner } = await setup();
    const { token } = (await owner.call('POST', '/api/auth/tokens', { name: 'agent' })).data;
    const asToken = { headers: { Authorization: `Bearer ${token}` } };
    for (const [method, path] of [['POST', '/api/auth/tokens'], ['POST', '/api/auth/invites'], ['GET', '/api/auth/tokens']] as const) {
      expect((await client().call(method, path, method === 'POST' ? { name: 'x' } : undefined, asToken)).status).toBe(403);
    }

    const code = (await owner.call('POST', '/api/auth/invites')).data.code;
    const partner = client();
    await partner.call('POST', '/api/auth/register', { email: 'partner@example.com', password: 'partner password', inviteCode: code });
    const id = (await owner.call('GET', '/api/auth/tokens')).data[0].id;
    await partner.call('DELETE', `/api/auth/tokens/${id}`);
    expect((await owner.call('GET', '/api/auth/tokens')).data).toHaveLength(1);
    expect((await partner.call('GET', '/api/auth/tokens')).data).toEqual([]);
  });

  it('needs a name', async () => {
    const { c } = await setup();
    expect((await c.call('POST', '/api/auth/tokens', { name: '  ' })).status).toBe(400);
  });
});
