import { describe, expect, it, vi } from 'vitest';
import { invalidate, peekLive, prefetchLive, resetLive } from '../lib/liveStore';
import { macrosFromWeight, PACE_KCAL_PER_KG } from '../lib/macroPreset';

describe('liveStore resetLive + invalidate', () => {
  it('clears unmounted entries without crashing and allows fresh reload', async () => {
    let calls = 0;
    const fetcher = vi.fn(async () => ({ count: ++calls }));
    prefetchLive('test:starter', fetcher);
    await new Promise((r) => setTimeout(r, 10));
    expect(peekLive<{ count: number }>('test:starter')).toEqual({ count: 1 });

    resetLive();
    expect(peekLive('test:starter')).toBeUndefined();

    prefetchLive('test:starter', fetcher);
    await new Promise((r) => setTimeout(r, 10));
    expect(peekLive<{ count: number }>('test:starter')).toEqual({ count: 2 });
    invalidate(() => true);
  });
});

describe('macrosFromWeight', () => {
  it('sets protein = 2x weight, fat = 1x weight, carbs = remaining kcal, fiber >= 30g', () => {
    const m = macrosFromWeight(80, PACE_KCAL_PER_KG.maintain);
    expect(m.protein).toBe(160);
    expect(m.fat).toBe(80);
    // 80 * 31 = 2480 kcal; protein = 640 kcal, fat = 720 kcal -> remaining 1120 kcal / 4 = 280g carbs
    expect(m.carbs).toBe(280);
    expect(m.fiber).toBe(30);
  });

  it('preserves a custom higher fiber target without scaling proportionally', () => {
    const m = macrosFromWeight(100, PACE_KCAL_PER_KG.bulk, 45);
    expect(m.protein).toBe(200);
    expect(m.fat).toBe(100);
    expect(m.fiber).toBe(45);
  });
});
