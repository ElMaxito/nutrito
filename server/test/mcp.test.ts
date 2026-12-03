import { beforeEach, describe, expect, it } from 'vitest';
import { handle } from '../api';
import { handleMcp } from '../mcp';
import type { Env } from '../env';
import { createD1 } from './d1';

let env: Env;
beforeEach(() => {
  env = { DB: createD1() } as Env;
});

async function setupToken(email = 'owner@example.com') {
  const setupRes = await handle(
    new Request('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'correct horse battery' }),
    }),
    env,
  );
  const cookie = setupRes.headers.get('Set-Cookie')!.split(';')[0];
  const tokRes = await handle(
    new Request('http://localhost/api/auth/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ name: 'claude-mcp' }),
    }),
    env,
  );
  const { token } = (await tokRes.json()) as { token: string };
  return { cookie, token };
}

async function rpc(method: string, params?: unknown, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await handleMcp(
    new Request('http://localhost/mcp', {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env,
  );
  return { status: res.status, data: res.status === 202 ? null : ((await res.json()) as any) };
}

describe('POST /mcp (Remote MCP Server)', () => {
  it('rejects unauthenticated requests with 401', async () => {
    await setupToken();
    const res = await rpc('tools/list');
    expect(res.status).toBe(401);
  });

  it('handles initialize, tools/list, and full food + diary + progress workflow', async () => {
    const { token } = await setupToken();

    const init = await rpc('initialize', {}, token);
    expect(init.status).toBe(200);
    expect(init.data.result.serverInfo.name).toBe('nutrito');

    const list = await rpc('tools/list', {}, token);
    const names = list.data.result.tools.map((t: any) => t.name);
    expect(names).toEqual(
      expect.arrayContaining(['get_day_summary', 'search_foods', 'list_meals', 'log_food', 'log_meal', 'add_food', 'get_progress', 'log_weight']),
    );

    // Add a food with package price & macros
    const added = await rpc('tools/call', {
      name: 'add_food',
      arguments: {
        name: 'Räuchertofu',
        brand: 'Bio',
        calories: 172,
        protein: 17.5,
        carbs: 2,
        fat: 10,
        fiber: 1.5,
        package_weight: 200,
        price: 1.69,
        currency: 'EUR',
      },
    }, token);
    expect(added.data.result.isError).toBeUndefined();

    // Search it back
    const found = await rpc('tools/call', { name: 'search_foods', arguments: { query: 'tofu' } }, token);
    expect(found.data.result.structuredContent.count).toBe(1);

    // Log 200g for dinner -> server scales macros & cost automatically
    const logged = await rpc('tools/call', {
      name: 'log_food',
      arguments: { food: 'Räuchertofu', grams: 200, meal_type: 'dinner', day: '2026-03-10' },
    }, token);
    expect(logged.data.result.structuredContent.logged).toMatchObject({
      calories: 344,
      protein: 35,
      price: 1.69,
    });

    // Day summary reflects logged meal & remaining calories/protein
    const day = await rpc('tools/call', { name: 'get_day_summary', arguments: { day: '2026-03-10' } }, token);
    expect(day.data.result.structuredContent.totals).toMatchObject({ calories: 344, protein: 35, cost: 1.69 });
    expect(day.data.result.structuredContent.meals.dinner).toHaveLength(1);

    // Log weight & check progress
    const w = await rpc('tools/call', { name: 'log_weight', arguments: { weight_kg: 74.5 } }, token);
    expect(w.data.result.structuredContent.weightKg).toBe(74.5);

    const prog = await rpc('tools/call', { name: 'get_progress', arguments: { days: 7 } }, token);
    expect(prog.data.result.structuredContent.latestWeightKg).toBe(74.5);
  });

  it('returns an MCP tool error (not 500) when logging an unknown food', async () => {
    const { token } = await setupToken();
    const res = await rpc('tools/call', { name: 'log_food', arguments: { food: 'Unicorn Steak', grams: 100 } }, token);
    expect(res.status).toBe(200);
    expect(res.data.result.isError).toBe(true);
    expect(res.data.result.content[0].text).toContain('not found');
  });

  it('logs saved meals via log_meal and keeps diaries isolated per token user', async () => {
    const { cookie, token: ownerToken } = await setupToken('owner@example.com');

    // Create an invite and register a second household member with their own token
    const invRes = await handle(
      new Request('http://localhost/api/auth/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: '{}',
      }),
      env,
    );
    const { code } = (await invRes.json()) as { code: string };
    const regRes = await handle(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: code, email: 'partner@example.com', password: 'correct horse battery' }),
      }),
      env,
    );
    const partnerCookie = regRes.headers.get('Set-Cookie')!.split(';')[0];
    const pTokRes = await handle(
      new Request('http://localhost/api/auth/tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: partnerCookie },
        body: JSON.stringify({ name: 'partner-mcp' }),
      }),
      env,
    );
    const { token: partnerToken } = (await pTokRes.json()) as { token: string };

    // Owner creates a shared meal via HTTP API
    await handle(
      new Request('http://localhost/api/meals/meal-oats', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({
          id: 'meal-oats',
          name: 'Protein Oats',
          shared: true,
          foods: [
            {
              quantity: 100,
              food: {
                barcode: 'oats',
                name: 'Oats',
                brand: 'Bio',
                servingSize: 100,
                servingUnit: 'g',
                totalWeight: 500,
                nutritionalInfo: { calories: 370, protein: 14, carbs: 59, fat: 7, fiber: 10, sugar: 1, sodium: 0 },
                price: { amount: 1.25, currency: 'EUR' },
              },
            },
          ],
          totalNutrition: { calories: 370, protein: 14, carbs: 59, fat: 7, fiber: 10, sugar: 1, sodium: 0 },
          totalCost: { amount: 0.25, currency: 'EUR' },
        }),
      }),
      env,
    );

    // Partner can list and log the shared meal into their own diary
    const listed = await rpc('tools/call', { name: 'list_meals', arguments: {} }, partnerToken);
    expect(listed.data.result.structuredContent.count).toBe(1);

    const logged = await rpc(
      'tools/call',
      { name: 'log_meal', arguments: { meal: 'Protein Oats', meal_type: 'breakfast', day: '2026-03-11' } },
      partnerToken,
    );
    expect(logged.data.result.structuredContent.itemsAdded).toBe(1);

    // Partner sees it; owner's diary for that day stays empty
    const partnerDay = await rpc('tools/call', { name: 'get_day_summary', arguments: { day: '2026-03-11' } }, partnerToken);
    expect(partnerDay.data.result.structuredContent.totals.calories).toBe(370);

    const ownerDay = await rpc('tools/call', { name: 'get_day_summary', arguments: { day: '2026-03-11' } }, ownerToken);
    expect(ownerDay.data.result.structuredContent.totals.calories).toBe(0);
  });
});
