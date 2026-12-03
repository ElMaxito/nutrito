import { beforeEach, describe, expect, it } from 'vitest';
import { handle } from '../api';
import type { Env } from '../env';
import { createD1 } from './d1';

let env: Env;
beforeEach(() => {
  env = { DB: createD1() } as Env; // built-in sign-in
});

type Opts = { headers?: Record<string, string>; raw?: string; auth?: string | null };

/** A signed-in browser (session cookie) or, with `token`, an API client. */
class Client {
  cookie = '';
  token = '';
  async call(method: string, path: string, body?: unknown, opts: Opts = {}) {
    const headers: Record<string, string> = { ...opts.headers };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    else if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined && !('Content-Type' in headers)) headers['Content-Type'] = 'application/json';
    const res = await handle(
      new Request(`http://localhost${path}`, { method, headers, body: opts.raw ?? (body === undefined ? undefined : JSON.stringify(body)) }),
      env,
    );
    const set = res.headers.get('Set-Cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, headers: res.headers, data: (await res.json()) as any };
  }
}

async function twoUsers() {
  const a = new Client();
  await a.call('POST', '/api/auth/setup', { email: 'a@example.com', password: 'password-a' });
  const { code } = (await a.call('POST', '/api/auth/invites')).data;
  const b = new Client();
  await b.call('POST', '/api/auth/register', { email: 'b@example.com', password: 'password-b', inviteCode: code });
  return { a, b };
}

const food = (over: Record<string, unknown> = {}) => ({
  barcode: '4001',
  name: 'Oats',
  brand: '',
  servingSize: 100,
  servingUnit: 'g',
  totalWeight: 500,
  price: { amount: 2, currency: 'EUR', store: '', date: 1 },
  nutritionalInfo: { calories: 370 },
  source: 'manual',
  ...over,
});
const meal = (id: string, name: string) => ({ id, name, foods: [] });
const entry = (id: string) => ({
  id, day: '2026-01-02', mealType: 'lunch', position: 1, createdAt: 1,
  item: { foodId: '4001', name: 'Oats', servingSize: 50, calories: 185, price: 1, currency: 'EUR' },
});

describe('POST /api/import', () => {
  it("can't overwrite or steal another user's meals and weights", async () => {
    const { a, b } = await twoUsers();
    await a.call('POST', '/api/import', { meals: [meal('m1', 'A meal')], weights: [{ id: 'w1', weight: 70, date: 1 }] });

    const attack = await b.call('POST', '/api/import', { meals: [meal('m1', 'Hijacked')], weights: [{ id: 'w1', weight: 99, date: 2 }] });
    expect(attack.status).toBe(200); // silently ignored, not an error

    expect((await a.call('GET', '/api/meals')).data.map((m: any) => m.name)).toEqual(['A meal']);
    expect((await a.call('GET', '/api/weights')).data).toEqual([{ id: 'w1', weight: 70, date: 1 }]);
    expect((await b.call('GET', '/api/meals')).data).toEqual([]);
    expect((await b.call('GET', '/api/weights')).data).toEqual([]);
  });

  it("still updates the caller's own rows", async () => {
    const { a } = await twoUsers();
    await a.call('POST', '/api/import', { meals: [meal('m1', 'Old')] });
    await a.call('POST', '/api/import', { meals: [meal('m1', 'New')] });
    expect((await a.call('GET', '/api/meals')).data.map((m: any) => m.name)).toEqual(['New']);
  });

  it('clamps future food timestamps so they cannot poison the shared catalog', async () => {
    const { a, b } = await twoUsers();
    const future = Date.now() + 10 * 365 * 86_400_000;
    await a.call('POST', '/api/import', { foods: [food({ name: 'Poisoned', lastUpdated: future })] });
    const [stored] = (await b.call('GET', '/api/foods')).data;
    expect(stored.lastUpdated).toBeLessThanOrEqual(Date.now());
    // A genuine later edit (in a subsequent millisecond) still wins.
    await new Promise((r) => setTimeout(r, 15));
    await b.call('POST', '/api/import', { foods: [food({ name: 'Fixed', lastUpdated: Date.now() })] });
    expect((await b.call('GET', '/api/foods')).data[0].name).toBe('Fixed');
  });
});

describe('CSRF and content type', () => {
  it('blocks cross-origin writes made with the session cookie', async () => {
    const { a } = await twoUsers();
    const bad = await a.call('POST', '/api/entries', { entries: [] }, { headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    const site = await a.call('DELETE', '/api/entries?ids=x', undefined, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
    expect(site.status).toBe(403);
    const same = await a.call('POST', '/api/entries', { entries: [] }, { headers: { Origin: 'http://localhost', 'Sec-Fetch-Site': 'same-origin' } });
    expect(same.status).toBe(200);
    const none = await a.call('POST', '/api/entries', { entries: [] }, { headers: { 'Sec-Fetch-Site': 'none' } });
    expect(none.status).toBe(200);
  });

  it('does not apply to Bearer-token clients, and never to reads', async () => {
    const { a } = await twoUsers();
    const { token } = (await a.call('POST', '/api/auth/tokens', { name: 'agent' })).data;
    const api = new Client();
    api.token = token;
    const cross = { headers: { Origin: 'https://other.example', 'Sec-Fetch-Site': 'cross-site' } };
    expect((await api.call('POST', '/api/entries', { entries: [] }, cross)).status).toBe(200);
    expect((await a.call('GET', '/api/entries?from=2026-01-01', undefined, cross)).status).toBe(200);
  });

  it('requires application/json for JSON bodies and blocks cross-origin auth posts', async () => {
    const { a } = await twoUsers();
    const text = await a.call('POST', '/api/entries', undefined, { headers: { 'Content-Type': 'text/plain' }, raw: '{"entries":[]}' });
    expect(text.status).toBe(415);
    const paramTrick = await a.call('POST', '/api/entries', undefined, {
      headers: { 'Content-Type': 'text/plain; x=application/json' },
      raw: '{"entries":[]}',
    });
    expect(paramTrick.status).toBe(415);
    const json = await a.call('POST', '/api/entries', { entries: [] }, { headers: { 'Content-Type': 'Application/JSON; charset=utf-8' } });
    expect(json.status).toBe(200);
    const crossLogin = await new Client().call('POST', '/api/auth/login', { email: 'a@example.com', password: 'password123' }, {
      headers: { Origin: 'https://evil.example' },
    });
    expect(crossLogin.status).toBe(403);
    const crossLogout = await a.call('POST', '/api/auth/logout', undefined, { headers: { Origin: 'https://evil.example' } });
    expect(crossLogout.status).toBe(403);
    const sameLogout = await a.call('POST', '/api/auth/logout', undefined, { headers: { Origin: 'http://localhost' } });
    expect(sameLogout.status).toBe(200);
  });
});

describe('input hardening', () => {
  it('answers 400, not 500, for malformed percent-encoding', async () => {
    const { a } = await twoUsers();
    for (const [method, path] of [
      ['DELETE', '/api/foods/%E0%A4%A'],
      ['GET', '/api/foods/%E0%A4%A/prices'],
      ['DELETE', '/api/meals/%E0%A4%A'],
      ['DELETE', '/api/weights/%E0%A4%A'],
      ['DELETE', '/api/auth/tokens/%E0%A4%A'],
      ['DELETE', '/api/auth/invites/%E0%A4%A'],
    ]) {
      const res = await a.call(method, path);
      expect([method, path, res.status]).toEqual([method, path, 400]);
    }
    expect((await a.call('PUT', '/api/foods/%E0%A4%A', food())).status).toBe(400);
    expect((await a.call('PUT', '/api/meals/%E0%A4%A', meal('x', 'x'))).status).toBe(400);
    expect((await a.call('PUT', '/api/weights/%E0%A4%A', { weight: 70 })).status).toBe(400);
  });

  it('rejects list or oversized tags, accepts small objects', async () => {
    const { a } = await twoUsers();
    expect((await a.call('PUT', '/api/foods/4001', food({ tags: ['vegan'] }))).status).toBe(400);
    expect((await a.call('PUT', '/api/foods/4001', food({ tags: 'vegan' }))).status).toBe(400);
    expect((await a.call('PUT', '/api/foods/4001', food({ tags: { blob: 'x'.repeat(5000) } }))).status).toBe(400);
    expect((await a.call('POST', '/api/import', { foods: [food({ tags: ['x'] })] })).status).toBe(400);
    const ok = await a.call('PUT', '/api/foods/4001', food({ tags: { vegan: true, co2: 0.4 } }));
    expect(ok.status).toBe(200);
    expect(ok.data.tags).toEqual({ vegan: true, co2: 0.4 });
    expect((await a.call('PUT', '/api/foods/4002', food({ barcode: '4002', tags: null }))).status).toBe(200);
  });

  it('sets security headers on successes and errors', async () => {
    const { a } = await twoUsers();
    for (const res of [await a.call('GET', '/api/me'), await a.call('GET', '/api/nope'), await new Client().call('GET', '/api/me')]) {
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
  });
});

describe('export and backup restore', () => {
  it('includes foods and round-trips through import', async () => {
    const { a } = await twoUsers();
    await a.call('PUT', '/api/foods/4001', food());
    await a.call('POST', '/api/entries', { entries: [entry('e1')] });
    await a.call('PUT', '/api/meals/m1', meal('m1', 'Porridge'));
    await a.call('PUT', '/api/weights/w1', { weight: 71.5, date: 5 });
    await a.call('PUT', '/api/goal', { calories: 2000, macros: { protein: 100, carbs: 200, fat: 60, fiber: 30 } });

    const backup = (await a.call('GET', '/api/export')).data;
    expect(backup.foods.map((f: any) => f.barcode)).toEqual(['4001']);
    expect(backup.entries).toHaveLength(1);

    // Restore into a fresh deployment, as one request and again (idempotent).
    env = { DB: createD1() } as Env;
    const fresh = new Client();
    await fresh.call('POST', '/api/auth/setup', { email: 'new@example.com', password: 'password-new' });
    for (let i = 0; i < 2; i++) expect((await fresh.call('POST', '/api/import', backup)).status).toBe(200);

    const again = (await fresh.call('GET', '/api/export')).data;
    for (const key of ['foods', 'entries', 'meals', 'weights', 'goal']) expect(again[key]).toEqual(backup[key]);
  });
});

describe('DELETE /api/foods/:id', () => {
  it('removes the food and its price history but keeps diary entries', async () => {
    const { a } = await twoUsers();
    await a.call('PUT', '/api/foods/4001', food());
    await a.call('PUT', '/api/foods/4001', food({ price: { amount: 3, currency: 'EUR', store: '', date: 2 } }));
    await a.call('PUT', '/api/foods/4002', food({ barcode: '4002', name: 'Rice' }));
    await a.call('POST', '/api/entries', { entries: [entry('e1')] });
    expect((await a.call('GET', '/api/foods/4001/prices')).data).toHaveLength(2);

    expect((await a.call('DELETE', '/api/foods/4001')).data).toEqual({ ok: true });

    expect((await a.call('GET', '/api/foods')).data.map((f: any) => f.barcode)).toEqual(['4002']);
    expect((await a.call('GET', '/api/foods/4001/prices')).data).toEqual([]);
    expect((await a.call('GET', '/api/foods/4002/prices')).data).toHaveLength(1);
    const day = (await a.call('GET', '/api/entries?from=2026-01-02')).data;
    expect(day).toHaveLength(1);
    expect(day[0].item).toMatchObject({ name: 'Oats', calories: 185, price: 1 });
  });

  it('refuses cross-origin deletes', async () => {
    const { a } = await twoUsers();
    expect((await a.call('DELETE', '/api/foods/4001', undefined, { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
  });
});

describe('household shared meals', () => {
  it('lets household members see shared meals without overwriting or deleting them', async () => {
    const { a, b } = await twoUsers();
    await a.call('PUT', '/api/meals/shared-1', { ...meal('shared-1', 'Tofu Scramble'), shared: true });
    await a.call('PUT', '/api/meals/priv-1', { ...meal('priv-1', 'Secret Snack'), shared: false });

    const aMeals = (await a.call('GET', '/api/meals')).data;
    expect(aMeals.map((m: any) => [m.id, m.isOwner]).sort()).toEqual([['priv-1', true], ['shared-1', true]]);

    const bMeals = (await b.call('GET', '/api/meals')).data;
    expect(bMeals.map((m: any) => [m.id, m.shared, m.isOwner])).toEqual([['shared-1', true, false]]);

    // Household member cannot overwrite or delete the owner's shared meal.
    await b.call('PUT', '/api/meals/shared-1', { ...meal('shared-1', 'Hijacked'), shared: true });
    await b.call('DELETE', '/api/meals/shared-1');
    const after = (await a.call('GET', '/api/meals')).data.find((m: any) => m.id === 'shared-1');
    expect(after.name).toBe('Tofu Scramble');
  });
});
