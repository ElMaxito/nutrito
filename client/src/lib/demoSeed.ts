import { addDays, todayKey } from './dates';
import { getLang, type Lang } from './i18n';
import { makeLogItem } from './nutrition';
import type { Entry, FoodItem, Meal, MealType, NutritionGoal, WeightLog } from '@/data/types';

export interface LocalDataset {
  foods: FoodItem[];
  priceHistory: Record<string, Array<{ amount: number; currency: string; store: string; weight: number; date: number }>>;
  entries: Entry[];
  meals: Meal[];
  goal: NutritionGoal | null;
  weights: WeightLog[];
}

function makeFood(
  barcode: string,
  name: string,
  brand: string,
  servingSize: number,
  totalWeight: number,
  priceAmount: number,
  store: string,
  n: { calories: number; protein: number; carbs: number; fat: number; fiber: number; sugar?: number; sodium?: number },
  now: number,
): FoodItem {
  return {
    barcode,
    name,
    brand,
    servingSize,
    servingUnit: 'g',
    totalWeight,
    price: { amount: priceAmount, currency: 'EUR', store, date: now },
    costPerGram: totalWeight > 0 ? priceAmount / totalWeight : 0,
    nutritionalInfo: {
      calories: n.calories,
      protein: n.protein,
      carbs: n.carbs,
      fat: n.fat,
      fiber: n.fiber,
      sugar: n.sugar ?? 0,
      sodium: n.sodium ?? 0,
    },
    lastUpdated: now,
    source: 'manual',
    tags: { vegan: true },
  };
}

/**
 * Curated everyday high-protein plant-based staples + 5 tested meals designed
 * around hitting ~2g protein / kg body weight cleanly and affordably.
 */
export function createVeganStarterPack(now = Date.now(), lang: Lang = getLang()): { foods: FoodItem[]; meals: Meal[] } {
  const de = lang === 'de';
  const foods: FoodItem[] = [
    makeFood('veg-smoked-tofu', de ? 'Räuchertofu' : 'Smoked Tofu (Räuchertofu)', 'Bio', 200, 200, 1.69, 'dm / Aldi', { calories: 172, protein: 17.5, carbs: 2.0, fat: 10.0, fiber: 1.5, sugar: 0.5, sodium: 420 }, now),
    makeFood('veg-soy-chunks', de ? 'Sojaschnetzel (trocken)' : 'Textured Soy Chunks (dry)', 'Soja-Schnetzel', 75, 250, 2.49, 'dm Bio', { calories: 340, protein: 50.0, carbs: 14.0, fat: 5.5, fiber: 16.0, sugar: 4.5, sodium: 20 }, now),
    makeFood('veg-seitan', de ? 'Seitan (zubereitet)' : 'Seitan Fix (prepared)', 'Bio', 150, 200, 2.59, 'Rewe Bio', { calories: 158, protein: 28.0, carbs: 6.0, fat: 2.2, fiber: 1.5, sugar: 1.0, sodium: 480 }, now),
    makeFood('veg-lentil-pasta', de ? 'Rote-Linsen-Pasta' : 'Red Lentil Pasta', 'Bio', 100, 250, 1.99, 'dm Bio', { calories: 356, protein: 26.0, carbs: 50.0, fat: 2.2, fiber: 10.5, sugar: 2.0, sodium: 10 }, now),
    makeFood('veg-soy-skyr', de ? 'Soja-Skyr ungesüßt' : 'Soy Skyr Unsweetened', de ? 'Alpro / Eigenmarke' : 'Alpro / Own Brand', 250, 400, 1.59, 'Lidl / Rewe', { calories: 62, protein: 6.8, carbs: 1.2, fat: 2.8, fiber: 0.9, sugar: 0.2, sodium: 45 }, now),
    makeFood('veg-pea-protein', de ? 'Erbsen- & Reisprotein Isolat' : 'Pea & Rice Protein Isolate', de ? 'Neutral / Vanille' : 'Neutral / Vanilla', 35, 1000, 21.99, 'Online', { calories: 375, protein: 80.0, carbs: 3.5, fat: 4.0, fiber: 3.0, sugar: 0.5, sodium: 450 }, now),
    makeFood('veg-oats', de ? 'Haferflocken (zart)' : 'Rolled Oats', de ? 'Vollkorn' : 'Wholegrain', 70, 500, 0.79, 'Aldi / Lidl', { calories: 372, protein: 13.5, carbs: 58.7, fat: 7.0, fiber: 10.0, sugar: 0.7, sodium: 5 }, now),
    makeFood('veg-edamame', de ? 'Edamame-Bohnen (geschält)' : 'Edamame Beans (shelled)', de ? 'TK' : 'Frozen', 120, 400, 2.29, 'Rewe', { calories: 122, protein: 12.0, carbs: 8.9, fat: 5.2, fiber: 5.2, sugar: 2.2, sodium: 6 }, now),
    makeFood('veg-red-lentils', de ? 'Rote Linsen (trocken)' : 'Red Lentils (dry)', 'Bio', 80, 500, 1.79, 'dm Bio', { calories: 352, protein: 25.0, carbs: 52.0, fat: 1.5, fiber: 11.0, sugar: 2.0, sodium: 6 }, now),
    makeFood('veg-nooch', de ? 'Hefeflocken' : 'Nutritional Yeast (Hefeflocken)', 'Bio', 15, 150, 3.49, 'dm Bio', { calories: 348, protein: 49.0, carbs: 14.0, fat: 5.0, fiber: 22.0, sugar: 1.0, sodium: 100 }, now),
    makeFood('veg-hemp-seeds', de ? 'Geschälte Hanfsamen' : 'Hulled Hemp Seeds', 'Bio', 20, 250, 4.99, 'dm Bio', { calories: 567, protein: 32.0, carbs: 4.5, fat: 48.0, fiber: 4.0, sugar: 1.5, sodium: 5 }, now),
    makeFood('veg-broccoli', de ? 'Brokkoli (frisch)' : 'Broccoli (fresh)', de ? 'Gemüse' : 'Produce', 200, 500, 1.49, de ? 'Wochenmarkt' : 'Market', { calories: 34, protein: 2.8, carbs: 4.0, fat: 0.4, fiber: 2.6, sugar: 1.7, sodium: 33 }, now),
    makeFood('veg-berries', de ? 'Beerenmischung (TK)' : 'Wild Mixed Berries', de ? 'TK' : 'Frozen', 100, 500, 2.79, 'Lidl', { calories: 48, protein: 1.0, carbs: 8.5, fat: 0.4, fiber: 4.5, sugar: 6.5, sodium: 1 }, now),
    makeFood('veg-tomato-sauce', de ? 'Passierte Tomaten' : 'Passata / Crushed Tomatoes', 'Bio', 200, 500, 1.19, 'Aldi', { calories: 29, protein: 1.4, carbs: 4.5, fat: 0.2, fiber: 1.5, sugar: 3.8, sodium: 180 }, now),
  ];

  const byId = new Map(foods.map((f) => [f.barcode, f]));
  const pick = (id: string, quantity: number) => ({ food: byId.get(id)!, quantity });

  const buildMeal = (
    id: string,
    name: string,
    description: string,
    prepTimeMinutes: number,
    items: Array<[string, number]>,
  ): Meal => {
    const mealFoods = items.map(([fid, qty]) => pick(fid, qty));
    const totalNutrition = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 };
    let amount = 0;
    for (const { food, quantity } of mealFoods) {
      const f = quantity / 100;
      totalNutrition.calories += food.nutritionalInfo.calories * f;
      totalNutrition.protein += food.nutritionalInfo.protein * f;
      totalNutrition.carbs += food.nutritionalInfo.carbs * f;
      totalNutrition.fat += food.nutritionalInfo.fat * f;
      totalNutrition.fiber += food.nutritionalInfo.fiber * f;
      totalNutrition.sugar += food.nutritionalInfo.sugar * f;
      totalNutrition.sodium += food.nutritionalInfo.sodium * f;
      amount += food.costPerGram * quantity;
    }
    return {
      id,
      name,
      description,
      prepTimeMinutes,
      foods: mealFoods,
      totalNutrition,
      totalCost: { amount, currency: 'EUR' },
      lastUpdated: now,
      shared: true,
      isOwner: true,
    };
  };

  const meals: Meal[] = [
    buildMeal(
      'meal-pro-oats',
      de ? 'High-Protein Soja-Skyr Oats' : 'High-Protein Soy Skyr Oats',
      de ? 'Cremige 47g-Protein-Frühstücksbowl – in 4 Minuten fertig und hält bis mittags satt.' : 'Creamy 47g protein breakfast bowl — takes 4 minutes and keeps you full until lunch.',
      4,
      [['veg-oats', 70], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
    ),
    buildMeal(
      'meal-lentil-bolognese',
      de ? 'Rote-Linsen-Pasta & Soja-Bolognese' : 'Red Lentil Pasta & Soy Bolognese',
      de ? '64g Pflanzenprotein + 26g Ballaststoffe für ~2,20 €. Sojaschnetzel direkt in der Tomatensoße ziehen lassen.' : '64g plant protein + 26g fiber for ~€2.20. Rehydrate soy chunks right in the tomato sauce.',
      15,
      [['veg-lentil-pasta', 100], ['veg-soy-chunks', 55], ['veg-tomato-sauce', 200], ['veg-nooch', 15]],
    ),
    buildMeal(
      'meal-tofu-edamame',
      de ? 'Knusprige Räuchertofu & Edamame Bowl' : 'Crispy Smoked Tofu & Edamame Bowl',
      de ? 'Knusprige Räuchertofu-Würfel mit Brokkoli, Edamame und Hanfsamen.' : 'Air-fried smoked tofu cubes with steamed broccoli, edamame, and hemp seeds.',
      12,
      [['veg-smoked-tofu', 200], ['veg-edamame', 140], ['veg-broccoli', 200], ['veg-hemp-seeds', 15]],
    ),
    buildMeal(
      'meal-seitan-stirfry',
      de ? 'Seitan & Brokkoli High-Protein Pfanne' : 'Seitan & Broccoli High-Density Stir-Fry',
      de ? 'Extrem mageres Pflanzenprotein — ideal, um abends das Proteinziel sauber zu schließen.' : 'Ultra-lean plant protein — ideal when closing your daily protein gap.',
      10,
      [['veg-seitan', 175], ['veg-broccoli', 220], ['veg-edamame', 100], ['veg-nooch', 10]],
    ),
    buildMeal(
      'meal-protein-shake',
      de ? 'Beeren-Protein-Skyr-Shake' : 'Berry Protein Skyr Shake',
      de ? 'Schneller Post-Workout-Snack: 35g sauberes Pflanzenprotein in 2 Minuten.' : 'Quick post-workout snack: 35g clean plant protein in 2 minutes.',
      2,
      [['veg-pea-protein', 35], ['veg-soy-skyr', 120], ['veg-berries', 80]],
    ),
  ];

  return { foods, meals };
}

/** Full 7-day realistic 2g/kg high-protein vegan demo dataset centered on today. */
export function createDemoDataset(now = Date.now(), lang: Lang = getLang()): LocalDataset {
  const { foods, meals } = createVeganStarterPack(now, lang);
  const byId = new Map(foods.map((f) => [f.barcode, f]));
  const today = todayKey();
  const entries: Entry[] = [];
  let seq = 1;

  const logItems = (day: string, mealType: MealType, items: Array<[string, number]>, dayOffset: number) => {
    const baseTime = now - dayOffset * 86_400_000;
    for (const [fid, qty] of items) {
      const f = byId.get(fid);
      if (!f) continue;
      const item = makeLogItem(f, qty);
      item.id = `demo-${day}-${mealType}-${seq++}`;
      entries.push({
        id: item.id,
        day,
        mealType,
        position: baseTime + seq,
        createdAt: baseTime + seq,
        item,
      });
    }
  };

  // Seed today + previous 6 days so Progress charts, streaks, and spending look alive.
  const schedules: Array<{ b: Array<[string, number]>; l: Array<[string, number]>; d: Array<[string, number]>; s: Array<[string, number]> }> = [
    // Today (~153g protein, ~2050 kcal — room left for a snack or tweak!)
    {
      b: [['veg-oats', 70], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
      l: [['veg-lentil-pasta', 100], ['veg-soy-chunks', 55], ['veg-tomato-sauce', 200], ['veg-nooch', 15]],
      d: [['veg-smoked-tofu', 180], ['veg-edamame', 120], ['veg-broccoli', 200]],
      s: [],
    },
    // Yesterday (~158g protein)
    {
      b: [['veg-oats', 65], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
      l: [['veg-seitan', 175], ['veg-broccoli', 220], ['veg-edamame', 100], ['veg-nooch', 10]],
      d: [['veg-smoked-tofu', 200], ['veg-red-lentils', 80], ['veg-tomato-sauce', 180]],
      s: [['veg-pea-protein', 30], ['veg-berries', 80]],
    },
    // -2 days
    {
      b: [['veg-oats', 75], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-hemp-seeds', 15]],
      l: [['veg-lentil-pasta', 100], ['veg-soy-chunks', 50], ['veg-tomato-sauce', 200], ['veg-nooch', 15]],
      d: [['veg-smoked-tofu', 200], ['veg-edamame', 140], ['veg-broccoli', 200]],
      s: [['veg-soy-skyr', 150], ['veg-berries', 90]],
    },
    // -3 days
    {
      b: [['veg-oats', 70], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
      l: [['veg-seitan', 160], ['veg-edamame', 120], ['veg-broccoli', 200]],
      d: [['veg-red-lentils', 100], ['veg-soy-chunks', 45], ['veg-tomato-sauce', 200], ['veg-nooch', 15]],
      s: [['veg-pea-protein', 35], ['veg-soy-skyr', 120]],
    },
    // -4 days
    {
      b: [['veg-oats', 70], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
      l: [['veg-smoked-tofu', 200], ['veg-edamame', 140], ['veg-broccoli', 200], ['veg-hemp-seeds', 15]],
      d: [['veg-lentil-pasta', 100], ['veg-soy-chunks', 55], ['veg-tomato-sauce', 200]],
      s: [['veg-pea-protein', 30]],
    },
    // -5 days
    {
      b: [['veg-oats', 65], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-berries', 100]],
      l: [['veg-seitan', 175], ['veg-broccoli', 220], ['veg-edamame', 100], ['veg-nooch', 10]],
      d: [['veg-smoked-tofu', 180], ['veg-red-lentils', 90], ['veg-tomato-sauce', 200]],
      s: [['veg-pea-protein', 35], ['veg-berries', 80]],
    },
    // -6 days
    {
      b: [['veg-oats', 75], ['veg-soy-skyr', 250], ['veg-pea-protein', 25], ['veg-hemp-seeds', 15]],
      l: [['veg-lentil-pasta', 100], ['veg-soy-chunks', 55], ['veg-tomato-sauce', 200], ['veg-nooch', 15]],
      d: [['veg-smoked-tofu', 200], ['veg-edamame', 120], ['veg-broccoli', 200]],
      s: [['veg-soy-skyr', 150], ['veg-berries', 80]],
    },
  ];

  schedules.forEach((sched, offset) => {
    const day = addDays(today, -offset);
    logItems(day, 'breakfast', sched.b, offset);
    logItems(day, 'lunch', sched.l, offset);
    logItems(day, 'dinner', sched.d, offset);
    logItems(day, 'snack', sched.s, offset);
  });

  const weights: WeightLog[] = [75.4, 75.3, 75.1, 75.2, 75.0, 74.9, 74.8].map((weight, i) => ({
    id: `demo-w-${i}`,
    weight,
    date: now - (6 - i) * 86_400_000,
  }));

  const priceHistory: LocalDataset['priceHistory'] = {};
  for (const f of foods) {
    priceHistory[f.barcode] = [{
      amount: f.price.amount,
      currency: f.price.currency,
      store: f.price.store,
      weight: f.totalWeight,
      date: f.price.date,
    }];
  }

  return {
    foods,
    priceHistory,
    entries,
    meals,
    goal: {
      calories: 2320,
      macros: { protein: 150, carbs: 265, fat: 65, fiber: 45 },
      weightGoal: 74,
      updatedAt: now,
    },
    weights,
  };
}
