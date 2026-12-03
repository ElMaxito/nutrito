import { beforeEach, describe, expect, it } from 'vitest';
import { localFetchApi, resetLocalCacheForTest } from '../lib/localApi';
import { todayKey } from '../lib/dates';

beforeEach(() => {
  resetLocalCacheForTest();
});

describe('localApi (demo & local-first modes)', () => {
  it('seeds a 2g/kg high-protein vegan demo dataset', async () => {
    const me = await localFetchApi<{ authMode: string }>('demo', 'GET', '/me');
    expect(me.authMode).toBe('demo');

    const foods = await localFetchApi<any[]>('demo', 'GET', '/foods');
    const meals = await localFetchApi<any[]>('demo', 'GET', '/meals');
    const entries = await localFetchApi<any[]>('demo', 'GET', `/entries?from=${todayKey()}&to=${todayKey()}`);
    const goal = await localFetchApi<any>('demo', 'GET', '/goal');

    expect(foods.length).toBeGreaterThanOrEqual(12);
    expect(meals.length).toBeGreaterThanOrEqual(5);
    expect(entries.length).toBeGreaterThan(0);
    expect(goal.macros.protein).toBe(150);
  });

  it('supports local-first CRUD and full export/import round-trip', async () => {
    const food = {
      barcode: 'tofu-1',
      name: 'Smoked Tofu',
      brand: 'Bio',
      servingSize: 200,
      servingUnit: 'g',
      totalWeight: 200,
      price: { amount: 1.69, currency: 'EUR', store: 'dm', date: 1 },
      costPerGram: 1.69 / 200,
      nutritionalInfo: { calories: 172, protein: 17.5, carbs: 2, fat: 10, fiber: 1.5, sugar: 0.5, sodium: 400 },
      lastUpdated: 1,
      source: 'manual',
    };
    await localFetchApi('local', 'PUT', '/foods/tofu-1', food);
    await localFetchApi('local', 'POST', '/entries', {
      entries: [{
        id: 'e1',
        day: '2026-03-01',
        mealType: 'lunch',
        position: 1,
        createdAt: 1,
        item: {
          id: 'e1', foodId: 'tofu-1', name: 'Smoked Tofu', servingSize: 200, servingUnit: 'g',
          calories: 344, protein: 35, carbs: 4, fat: 20, fiber: 3, sugar: 1, sodium: 800, price: 1.69, currency: 'EUR',
        },
      }],
    });
    await localFetchApi('local', 'PUT', '/meals/m1', { id: 'm1', name: 'Tofu Bowl', foods: [{ food, quantity: 200 }], shared: true });
    await localFetchApi('local', 'PUT', '/goal', { calories: 2200, macros: { protein: 150, carbs: 250, fat: 65, fiber: 40 } });
    await localFetchApi('local', 'PUT', '/weights/w1', { weight: 75, date: 10 });

    const exported = await localFetchApi<any>('local', 'GET', '/export');
    expect(exported.format).toBe('nutrito-export');
    expect(exported.foods).toHaveLength(1);
    expect(exported.entries).toHaveLength(1);
    expect(exported.meals).toHaveLength(1);
    expect(exported.weights).toHaveLength(1);

    // Import into a clean local store and verify round-trip
    resetLocalCacheForTest();
    await localFetchApi('local', 'POST', '/import', exported);
    const foods = await localFetchApi<any[]>('local', 'GET', '/foods');
    const meals = await localFetchApi<any[]>('local', 'GET', '/meals');
    const weights = await localFetchApi<any[]>('local', 'GET', '/weights');
    expect(foods.map((f) => f.barcode)).toEqual(['tofu-1']);
    expect(meals.map((m) => m.name)).toEqual(['Tofu Bowl']);
    expect(weights).toHaveLength(1);
  });
});
