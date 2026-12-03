import { get, put } from '@/lib/api';
import { mutate, setLive } from '@/lib/liveStore';
import { caloriesFromMacros, num } from '@/lib/nutrition';
import type { NutritionGoal } from './types';

// API: GET/PUT /api/goal

export const DEFAULT_GOAL = { calories: 2000, macros: { protein: 100, carbs: 250, fat: 65, fiber: 30 } };

export const goalLiveKey = (uid: string) => `goal:${uid}`;

export const fetchGoal = () =>
  get<NutritionGoal | null>('/goal').then((g) => {
    if (!g) return null;
    const macros = { protein: num(g.macros?.protein), carbs: num(g.macros?.carbs), fat: num(g.macros?.fat), fiber: num(g.macros?.fiber) };
    return { macros, calories: num(g.calories) || caloriesFromMacros(macros), weightGoal: num(g.weightGoal) || undefined, updatedAt: g.updatedAt };
  });

interface GoalInput {
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  weightGoal?: number;
}

export function saveGoal(uid: string, input: GoalInput) {
  const macros = { protein: input.protein, carbs: input.carbs, fat: input.fat, fiber: input.fiber };
  const goal: NutritionGoal = { macros, calories: caloriesFromMacros(macros), weightGoal: input.weightGoal, updatedAt: Date.now() };
  const key = goalLiveKey(uid);
  return mutate([key], () => setLive<NutritionGoal | null>(key, () => goal), () => put('/goal', goal));
}
