export type GoalPace = 'cut' | 'maintain' | 'bulk';

export const PACE_KCAL_PER_KG: Record<GoalPace, number> = {
  cut: 26,
  maintain: 31,
  bulk: 35,
};

export interface MacroTargets {
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
}

/**
 * Computes daily macro targets from body weight (kg):
 * - Protein: 2 g / kg
 * - Fat:     1 g / kg
 * - Carbs:   remaining calories (min 50 g)
 * - Fiber:   minimum 30 g (never scaled proportionally; keeps a higher custom target)
 */
export function macrosFromWeight(weightKg: number, kcalPerKg: number, currentFiber = 30): MacroTargets {
  const protein = Math.round(weightKg * 2);
  const fat = Math.round(weightKg * 1);
  const totalKcal = Math.round(weightKg * kcalPerKg);
  const carbs = Math.max(50, Math.round((totalKcal - protein * 4 - fat * 9) / 4));
  const fiber = Math.max(30, Math.round(currentFiber || 30));
  return { protein, fat, carbs, fiber };
}
