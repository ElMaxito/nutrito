import { NUTRIENT_KEYS, emptyTotals, num } from '@/lib/nutrition';
import type { FoodItem, NutritionalInfo } from './types';

// Open Food Facts – free product database. Only the fields we need are
// requested to keep responses small.

const FIELDS = [
  'code', 'product_name', 'product_name_de', 'product_name_en', 'generic_name', 'brands',
  'quantity', 'product_quantity', 'serving_quantity', 'nutriments',
].join(',');

export type OffProduct = Omit<FoodItem, 'price' | 'costPerGram' | 'lastUpdated'> & {
  price?: FoodItem['price'];
};

/** "500 g", "1,5kg", "2 x 125 g", "750ml" → grams (ml counted as g). */
export function parseQuantity(text: string | undefined): number {
  if (!text) return 0;
  const s = text.toLowerCase().replace(',', '.').replace(/\s+/g, '');
  const multi = s.match(/(\d+)x(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/);
  const single = s.match(/(\d+(?:\.\d+)?)(kg|g|ml|cl|l)\b/);
  const m = multi ? [multi[0], String(num(multi[1]) * num(multi[2])), multi[3]] : single;
  if (!m) return 0;
  const value = num(m[1]);
  const factor: Record<string, number> = { kg: 1000, g: 1, l: 1000, cl: 10, ml: 1 };
  return Math.round(value * (factor[m[2]] ?? 1));
}

function toFood(p: Record<string, any>): OffProduct | null {
  const code = String(p.code ?? '').trim();
  const name = (p.product_name_de || p.product_name || p.product_name_en || p.generic_name || '').trim();
  if (!code || !name) return null;
  const n = p.nutriments ?? {};
  const kcal = n['energy-kcal_100g'] ?? n['energy-kcal'] ?? (num(n['energy_100g']) ? num(n['energy_100g']) / 4.184 : 0);
  const info: NutritionalInfo = {
    ...emptyTotals(),
    calories: num(kcal),
    protein: num(n.proteins_100g ?? n.proteins),
    carbs: num(n.carbohydrates_100g ?? n.carbohydrates),
    fat: num(n.fat_100g ?? n.fat),
    fiber: num(n.fiber_100g ?? n.fiber),
    sugar: num(n.sugars_100g ?? n.sugars),
    sodium: num(n.sodium_100g ?? n.sodium) * 1000, // g → mg
  };
  for (const key of NUTRIENT_KEYS) info[key] = Math.round(info[key] * 10) / 10;
  return {
    barcode: code,
    name,
    brand: (p.brands || '').split(',')[0].trim(),
    servingSize: num(p.serving_quantity) || 100,
    servingUnit: 'g',
    totalWeight: num(p.product_quantity) || parseQuantity(p.quantity),
    nutritionalInfo: info,
    source: 'api',
    openFoodFactsId: code,
  };
}

async function getJson(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Open Food Facts: HTTP ${res.status}`);
  return res.json();
}

export async function lookupBarcode(barcode: string, signal?: AbortSignal): Promise<OffProduct | null> {
  const data = await getJson(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`,
    signal,
  );
  return data?.status === 1 && data.product ? toFood({ code: barcode, ...data.product }) : null;
}

export async function searchProducts(term: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const params = new URLSearchParams({
    search_terms: term,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '25',
    fields: FIELDS,
  });
  const data = await getJson(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, signal);
  return (data?.products ?? []).map(toFood).filter(Boolean) as OffProduct[];
}

/** Turn an Open Food Facts product into a full FoodItem draft (price unknown). */
export const offToDraft = (p: OffProduct): Omit<FoodItem, 'costPerGram' | 'lastUpdated'> => ({
  ...p,
  price: p.price ?? { amount: 0, currency: 'EUR', store: '', date: Date.now() },
});
