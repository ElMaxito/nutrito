import { HttpError } from './env';

// Minimal input sanitising: everything stored is rebuilt from known fields.

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const NUTRIENTS = ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const;

export const num = (v: unknown, fallback = 0) => {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : fallback;
};
export const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : v == null ? '' : String(v).slice(0, max));
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const id = (v: unknown, what = 'id') => {
  const s = str(v, 200).trim();
  if (!s) throw new HttpError(400, `Missing ${what}`);
  return s;
};
export const mealType = (v: unknown) => {
  if (!MEAL_TYPES.includes(v as never)) throw new HttpError(400, 'Invalid meal type');
  return v as (typeof MEAL_TYPES)[number];
};
export const arr = <T>(v: unknown, max = 5000): T[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new HttpError(400, 'Expected a list');
  if (v.length > max) throw new HttpError(413, `Too many items (max ${max})`);
  return v as T[];
};

function nutrients(src: Record<string, unknown> | undefined) {
  const out: Record<string, number> = {};
  for (const k of NUTRIENTS) out[k] = num(src?.[k]);
  return out;
}

export function logItem(v: any) {
  return {
    foodId: str(v?.foodId),
    name: str(v?.name) || 'Unnamed food',
    servingSize: num(v?.servingSize),
    servingUnit: str(v?.servingUnit, 12) || 'g',
    ...nutrients(v),
    price: num(v?.price),
    currency: str(v?.currency, 3) || 'EUR',
  };
}

/** Community metadata: a small plain object (not a list, not a blob). */
function tags(v: any) {
  if (v?.tags === undefined || v.tags === null) return {};
  if (typeof v.tags !== 'object' || Array.isArray(v.tags) || JSON.stringify(v.tags).length > 4096) {
    throw new HttpError(400, 'Invalid or oversized tags');
  }
  return { tags: v.tags };
}

export function food(v: any) {
  const totalWeight = num(v?.totalWeight);
  const amount = num(v?.price?.amount);
  return {
    barcode: id(v?.barcode, 'barcode'),
    name: str(v?.name) || 'Unnamed food',
    brand: str(v?.brand),
    servingSize: num(v?.servingSize, 100) || 100,
    servingUnit: str(v?.servingUnit, 12) || 'g',
    totalWeight,
    price: {
      amount,
      currency: str(v?.price?.currency, 3) || 'EUR',
      store: str(v?.price?.store),
      date: num(v?.price?.date, Date.now()),
    },
    costPerGram: totalWeight > 0 ? amount / totalWeight : 0,
    nutritionalInfo: nutrients(v?.nutritionalInfo),
    lastUpdated: num(v?.lastUpdated, Date.now()),
    source: v?.source === 'api' ? 'api' : 'manual',
    ...(v?.openFoodFactsId ? { openFoodFactsId: str(v.openFoodFactsId) } : {}),
    // Room for community metadata (vegan, origin, CO₂ …) without migrations.
    ...tags(v),
  };
}

export function meal(v: any) {
  return {
    name: str(v?.name, 120).trim() || 'Unnamed meal',
    description: str(v?.description, 2000),
    prepTimeMinutes: num(v?.prepTimeMinutes),
    foods: arr<any>(v?.foods, 200).map((f) => ({ food: food(f?.food), quantity: num(f?.quantity) })),
    ...(v?.shared ? { shared: true } : {}),
  };
}

export function goal(v: any) {
  const macros = {
    protein: num(v?.macros?.protein),
    carbs: num(v?.macros?.carbs),
    fat: num(v?.macros?.fat),
    fiber: num(v?.macros?.fiber),
  };
  return {
    macros,
    calories: num(v?.calories) || macros.protein * 4 + macros.carbs * 4 + macros.fat * 9,
    ...(num(v?.weightGoal) > 0 ? { weightGoal: num(v.weightGoal) } : {}),
  };
}
