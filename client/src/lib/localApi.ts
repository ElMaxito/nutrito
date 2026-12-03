import { ApiError } from './api';
import { createDemoDataset, type LocalDataset } from './demoSeed';
import type { Lang } from './i18n';
import type { RuntimeMode } from './runtimeMode';
import type { Entry, FoodItem, Meal, NutritionGoal, WeightLog } from '@/data/types';

// Local-first IndexedDB engine + ephemeral demo engine that speaks the exact
// same JSON contract as server/api.ts. Zero backend required; JSON backups
// round-trip identically with a self-hosted Cloudflare D1 instance.

const DB_NAME = 'nutrito-local-v1';
const STORE_NAME = 'state';
const RECORD_KEY = 'dataset';
const LS_FALLBACK_KEY = 'nutrito:local_dataset:v1';

const emptyDataset = (): LocalDataset => ({
  foods: [],
  priceHistory: {},
  entries: [],
  meals: [],
  goal: null,
  weights: [],
});

let demoState: LocalDataset | null = null;
let localState: LocalDataset | null = null;
let localLoadPromise: Promise<LocalDataset> | null = null;

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readLocalDataset(): Promise<LocalDataset> {
  const db = await openIdb();
  if (db) {
    const data = await new Promise<LocalDataset | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(RECORD_KEY);
        req.onsuccess = () => resolve((req.result as LocalDataset | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (data) return { ...emptyDataset(), ...data };
  }
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LS_FALLBACK_KEY) : null;
    if (raw) return { ...emptyDataset(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return emptyDataset();
}

async function persistLocalDataset(data: LocalDataset): Promise<void> {
  const db = await openIdb();
  if (db) {
    const ok = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, RECORD_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (ok) return;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(data));
    }
  } catch {
    /* ignore */
  }
}

async function getState(mode: 'local' | 'demo'): Promise<LocalDataset> {
  if (mode === 'demo') {
    if (!demoState) demoState = createDemoDataset();
    return demoState;
  }
  if (localState) return localState;
  if (!localLoadPromise) {
    localLoadPromise = readLocalDataset().then((d) => {
      localState = d;
      return d;
    });
  }
  return localLoadPromise;
}

export function resetDemoDataset(lang?: Lang) {
  demoState = createDemoDataset(Date.now(), lang);
}

export function resetLocalCacheForTest() {
  localState = null;
  localLoadPromise = null;
  demoState = null;
}

function decode(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new ApiError(400, 'Malformed URL parameter');
  }
}

/** Handles all /api/* calls locally in 'local' (IndexedDB) or 'demo' (in-memory) mode. */
export async function localFetchApi<T = unknown>(
  mode: Exclude<RuntimeMode, 'remote'>,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const url = new URL(path, 'https://local.nutrito');
  const pathname = url.pathname.replace(/\/$/, '') || '/';
  const state = await getState(mode);
  const save = async () => {
    if (mode === 'local') await persistLocalDataset(state);
  };

  // Account
  if (method === 'GET' && pathname === '/me') {
    return {
      id: mode,
      email: mode === 'demo' ? 'Interactive Demo' : 'Stored on this device',
      authMode: mode,
      role: 'owner',
    } as T;
  }

  // Entries
  if (method === 'GET' && pathname === '/entries') {
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? from;
    const rows = state.entries
      .filter((e) => e.day >= from && e.day <= to)
      .sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
    return rows as T;
  }
  if (method === 'POST' && pathname === '/entries') {
    const incoming = ((body as { entries?: Entry[] })?.entries ?? []);
    const byId = new Map(state.entries.map((e) => [e.id, e]));
    for (const e of incoming) {
      byId.set(e.id, { ...e, item: { ...e.item, id: e.id } });
    }
    state.entries = [...byId.values()];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && pathname === '/entries') {
    const ids = new Set((url.searchParams.get('ids') ?? '').split(',').filter(Boolean));
    state.entries = state.entries.filter((e) => !ids.has(e.id));
    await save();
    return { ok: true } as T;
  }

  // Recent foods
  if (method === 'GET' && pathname === '/recent') {
    const cutoff = Date.now() - 180 * 86_400_000;
    const byFood = new Map<string, { foodId: string; lastUsed: number; uses: number; lastAmount: number }>();
    const sorted = [...state.entries].sort((a, b) => b.createdAt - a.createdAt);
    for (const e of sorted) {
      const foodId = e.item?.foodId;
      if (!foodId || e.createdAt <= cutoff) continue;
      const cur = byFood.get(foodId);
      if (!cur) {
        byFood.set(foodId, { foodId, lastUsed: e.createdAt, uses: 1, lastAmount: e.item.servingSize });
      } else {
        cur.uses += 1;
      }
    }
    return [...byFood.values()].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 40) as T;
  }

  // Foods
  if (method === 'GET' && pathname === '/foods') {
    return [...state.foods].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) as T;
  }
  const foodPricesMatch = pathname.match(/^\/foods\/([^/]+)\/prices$/);
  if (method === 'GET' && foodPricesMatch) {
    const id = decode(foodPricesMatch[1]);
    return [...(state.priceHistory[id] ?? [])].sort((a, b) => b.date - a.date).slice(0, 100) as T;
  }
  const foodMatch = pathname.match(/^\/foods\/([^/]+)$/);
  if (method === 'PUT' && foodMatch) {
    const id = decode(foodMatch[1]);
    const raw = body as FoodItem;
    const now = Date.now();
    const totalWeight = Number(raw.totalWeight) || 0;
    const amount = Number(raw.price?.amount) || 0;
    const food: FoodItem = {
      ...raw,
      barcode: id,
      totalWeight,
      price: {
        amount,
        currency: raw.price?.currency || 'EUR',
        store: raw.price?.store || '',
        date: raw.price?.date || now,
      },
      costPerGram: totalWeight > 0 ? amount / totalWeight : 0,
      lastUpdated: now,
    };
    const old = state.foods.find((f) => f.barcode === id);
    state.foods = [food, ...state.foods.filter((f) => f.barcode !== id)];
    if (!old || old.price.amount !== food.price.amount || old.totalWeight !== food.totalWeight) {
      const list = state.priceHistory[id] ?? [];
      list.push({
        amount: food.price.amount,
        currency: food.price.currency,
        store: food.price.store,
        weight: food.totalWeight,
        date: now,
      });
      state.priceHistory[id] = list;
    }
    await save();
    return food as T;
  }
  if (method === 'DELETE' && foodMatch) {
    const id = decode(foodMatch[1]);
    state.foods = state.foods.filter((f) => f.barcode !== id);
    delete state.priceHistory[id];
    await save();
    return { ok: true } as T;
  }

  // Meals
  if (method === 'GET' && pathname === '/meals') {
    return [...state.meals]
      .sort((a, b) => b.lastUpdated - a.lastUpdated)
      .map((m) => ({ ...m, isOwner: true })) as T;
  }
  const mealMatch = pathname.match(/^\/meals\/([^/]+)$/);
  if (method === 'PUT' && mealMatch) {
    const id = decode(mealMatch[1]);
    const m = body as Meal;
    const next: Meal = { ...m, id, lastUpdated: Date.now(), isOwner: true };
    state.meals = [next, ...state.meals.filter((x) => x.id !== id)];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && mealMatch) {
    const id = decode(mealMatch[1]);
    state.meals = state.meals.filter((m) => m.id !== id);
    await save();
    return { ok: true } as T;
  }

  // Goal
  if (method === 'GET' && pathname === '/goal') {
    return state.goal as T;
  }
  if (method === 'PUT' && pathname === '/goal') {
    const g = body as NutritionGoal;
    state.goal = { ...g, updatedAt: Date.now() };
    await save();
    return state.goal as T;
  }

  // Weights
  if (method === 'GET' && pathname === '/weights') {
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get('limit')) || 90));
    return [...state.weights].sort((a, b) => b.date - a.date).slice(0, limit) as T;
  }
  const weightMatch = pathname.match(/^\/weights\/([^/]+)$/);
  if (method === 'PUT' && weightMatch) {
    const id = decode(weightMatch[1]);
    const w = body as { weight: number; date?: number };
    const next: WeightLog = { id, weight: Number(w.weight), date: Number(w.date) || Date.now() };
    state.weights = [next, ...state.weights.filter((x) => x.id !== id)];
    await save();
    return { ok: true } as T;
  }
  if (method === 'DELETE' && weightMatch) {
    const id = decode(weightMatch[1]);
    state.weights = state.weights.filter((w) => w.id !== id);
    await save();
    return { ok: true } as T;
  }

  // Export & Import (exact same format as server/api.ts)
  if (method === 'GET' && pathname === '/export') {
    return {
      format: 'nutrito-export',
      version: 1,
      exportedAt: new Date().toISOString(),
      user: mode === 'demo' ? 'demo@nutrito.local' : 'local@device',
      entries: [...state.entries].sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position),
      meals: state.meals,
      goal: state.goal,
      weights: state.weights,
      foods: [...state.foods].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })),
    } as T;
  }
  if (method === 'POST' && pathname === '/import') {
    const b = (body ?? {}) as Partial<LocalDataset>;
    let written = 0;
    if (Array.isArray(b.foods)) {
      const map = new Map(state.foods.map((f) => [f.barcode, f]));
      for (const f of b.foods) {
        if (!f?.barcode) continue;
        const prev = map.get(f.barcode);
        if (!prev || (f.lastUpdated ?? 0) >= prev.lastUpdated) {
          map.set(f.barcode, f);
        }
        written++;
      }
      state.foods = [...map.values()];
    }
    if (Array.isArray(b.entries)) {
      const map = new Map(state.entries.map((e) => [e.id, e]));
      for (const e of b.entries) {
        if (!e?.id) continue;
        map.set(e.id, { ...e, item: { ...e.item, id: e.id } });
        written++;
      }
      state.entries = [...map.values()];
    }
    if (Array.isArray(b.meals)) {
      const map = new Map(state.meals.map((m) => [m.id, m]));
      for (const m of b.meals) {
        if (!m?.id) continue;
        map.set(m.id, { ...m, isOwner: true });
        written++;
      }
      state.meals = [...map.values()];
    }
    if (b.goal) {
      state.goal = { ...b.goal, updatedAt: Date.now() };
      written++;
    }
    if (Array.isArray(b.weights)) {
      const map = new Map(state.weights.map((w) => [w.id, w]));
      for (const w of b.weights) {
        if (!w?.id || !(Number(w.weight) > 0)) continue;
        map.set(w.id, { id: w.id, weight: Number(w.weight), date: Number(w.date) || Date.now() });
        written++;
      }
      state.weights = [...map.values()];
    }
    await save();
    return { ok: true, written } as T;
  }

  throw new ApiError(404, `Not found: ${method} ${pathname}`);
}
