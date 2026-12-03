import { useMemo } from 'react';
import { toast } from 'sonner';
import { useUid } from '@/lib/auth';
import type { DayKey } from '@/lib/dates';
import { peekLive } from '@/lib/liveStore';
import { foodFromLogItem, makeLogItem, newId, rescaleItem } from '@/lib/nutrition';
import { reportError } from '@/lib/notify';
import { deleteEntries, saveEntries } from '@/data/entries';
import { foodsLiveKey } from '@/data/foods';
import { saveMeal } from '@/data/meals';
import { markRecent } from '@/data/recentFoods';
import { MEAL_LABELS, type Entry, type FoodItem, type LoggedItem, type Meal, type MealType } from '@/data/types';

/** All diary mutations, with feedback and undo. Nothing here blocks the UI. */
export function useDiaryActions() {
  const uid = useUid();

  return useMemo(() => {
    const toEntries = (day: DayKey, mealType: MealType, items: LoggedItem[]): Entry[] => {
      const now = Date.now();
      return items.map((item, i) => ({ id: item.id, day, mealType, position: now + i, createdAt: now + i, item }));
    };

    const add = (day: DayKey, mealType: MealType, items: LoggedItem[], message: string) => {
      const entries = toEntries(day, mealType, items);
      saveEntries(uid, entries);
      toast.success(message, {
        duration: 4000,
        action: { label: 'Undo', onClick: () => deleteEntries(uid, day, entries.map((e) => e.id)) },
      });
    };

    return {
      addFood(day: DayKey, mealType: MealType, food: FoodItem, grams: number) {
        markRecent(uid, food, grams);
        add(day, mealType, [makeLogItem(food, grams)], `${food.name} added to ${MEAL_LABELS[mealType]}`);
      },

      addMeal(day: DayKey, mealType: MealType, meal: Meal) {
        if (!meal.foods.length) return void toast.error(`"${meal.name}" has no ingredients`);
        add(
          day,
          mealType,
          meal.foods.map(({ food, quantity }) => makeLogItem(food, quantity)),
          `${meal.name} added to ${MEAL_LABELS[mealType]}`,
        );
      },

      /** Add a complete meal eaten on another day (fresh ids, same amounts). */
      addPastMeal(day: DayKey, mealType: MealType, entries: Entry[], label: string) {
        add(
          day,
          mealType,
          entries.map((e) => ({ ...e.item, id: newId() })),
          `Added ${entries.length} item${entries.length === 1 ? '' : 's'} from ${label} to ${MEAL_LABELS[mealType]}`,
        );
      },

      setAmount(entry: Entry, grams: number) {
        if (grams === entry.item.servingSize) return;
        saveEntries(uid, [{ ...entry, item: rescaleItem(entry.item, grams) }]);
      },

      move(entry: Entry, to: MealType) {
        saveEntries(uid, [{ ...entry, mealType: to, position: Date.now() }]);
        toast.success(`Moved to ${MEAL_LABELS[to]}`, { duration: 2000 });
      },

      remove(entry: Entry) {
        deleteEntries(uid, entry.day, [entry.id]);
        toast(`Removed ${entry.item.name}`, {
          action: { label: 'Undo', onClick: () => saveEntries(uid, [entry]) },
        });
      },

      /** Save the current entries of a meal as a reusable meal. */
      saveAsMeal(name: string, entries: Entry[], shared = true) {
        const catalog = new Map((peekLive<FoodItem[]>(foodsLiveKey) ?? []).map((f) => [f.barcode, f]));
        const foods = entries.map(({ item }) => ({
          food: foodFromLogItem(item, catalog.get(item.foodId)),
          quantity: item.servingSize,
        }));
        saveMeal(uid, { name, foods, shared }).catch((e) => reportError(e, 'Could not save meal'));
        toast.success(`Saved "${name}" to ${shared ? 'household meals' : 'your meals'}`);
      },
    };
  }, [uid]);
}
