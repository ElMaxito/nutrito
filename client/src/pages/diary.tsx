import { useCallback, useState } from 'react';
import { DailySummary } from '@/components/diary/DailySummary';
import { DateNavigation } from '@/components/diary/DateNavigation';
import { EntryEditor } from '@/components/diary/EntryEditor';
import { MealSection } from '@/components/diary/MealSection';
import { SaveMealDialog } from '@/components/diary/SaveMealDialog';
import { FoodPicker } from '@/components/food/FoodPicker';
import { PreviousMealsDialog } from '@/components/diary/PreviousMeals';
import { Skeleton } from '@/components/ui/skeleton';
import { MEAL_LABELS, MEAL_TYPES, type MealType } from '@/data/types';
import { useDay, useGoal, type MealEntry } from '@/hooks/data';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { setSelectedDay, useSelectedDay } from '@/hooks/useSelectedDay';
import { addDays, daysBetween, formatDayShort, weekdayShort } from '@/lib/dates';
import { useSwipe } from '@/lib/useSwipe';

export default function DiaryPage() {
  const day = useSelectedDay();
  const { view, ready } = useDay(day);
  const { effective: goals } = useGoal();
  const actions = useDiaryActions();

  const [picker, setPicker] = useState<{ mealType: MealType; mode: 'search' | 'scan' } | null>(null);
  const [editing, setEditing] = useState<{ entry: MealEntry; mealType: MealType } | null>(null);
  const [saving, setSaving] = useState<MealType | null>(null);
  const [previous, setPrevious] = useState<MealType | null>(null);

  const swipe = useSwipe((dir) => setSelectedDay(addDays(day, dir === 'left' ? 1 : -1)));

  // Stable callbacks keep the memoized meal sections from re-rendering.
  const onAdd = useCallback((mealType: MealType, mode: 'search' | 'scan' = 'search') => setPicker({ mealType, mode }), []);
  const onEdit = useCallback((entry: MealEntry, mealType: MealType) => setEditing({ entry, mealType }), []);

  return (
    <div {...swipe} className="min-h-full">
      {ready ? (
        <DailySummary nutrition={view.nutrition} cost={view.cost} currency={view.currency} goals={goals} />
      ) : (
        <Skeleton className="h-[180px] rounded-xl bg-white/70" />
      )}

      <DateNavigation day={day} onChange={setSelectedDay} />

      <div className="space-y-4">
        {MEAL_TYPES.map((mealType) =>
          ready ? (
            <MealSection
              key={mealType}
              meal={view.meals[mealType]}
              onAdd={onAdd}
              onEdit={onEdit}
              onSaveAsMeal={setSaving}
              onPrevious={setPrevious}
            />
          ) : (
            <Skeleton key={mealType} className="h-[68px] rounded-xl bg-white/80" />
          ),
        )}
      </div>

      {picker && (
        <FoodPicker
          target={{ kind: 'diary', day, mealType: picker.mealType }}
          initialMode={picker.mode}
          onClose={() => setPicker(null)}
        />
      )}

      <EntryEditor
        entry={editing?.entry ?? null}
        mealType={editing?.mealType ?? 'snack'}
        onClose={() => setEditing(null)}
        onSave={actions.setAmount}
        onMove={actions.move}
        onDelete={(entry) => actions.remove(entry)}
      />

      {previous && (
        <PreviousMealsDialog
          day={day}
          mealType={previous}
          onClose={() => setPrevious(null)}
          onPick={(meal) => {
            const ago = daysBetween(meal.day, day);
            const label = ago === 1 ? 'yesterday' : ago < 7 ? weekdayShort(meal.day) : formatDayShort(meal.day);
            actions.addPastMeal(day, previous, meal.entries, label);
            setPrevious(null);
          }}
        />
      )}

      <SaveMealDialog
        open={saving !== null}
        defaultName={saving ? `${MEAL_LABELS[saving]} ${formatDayShort(day)}` : ''}
        itemCount={saving ? view.meals[saving].entries.length : 0}
        onClose={() => setSaving(null)}
        onSave={(name, shared) => saving && actions.saveAsMeal(name, view.meals[saving].entries, shared)}
      />
    </div>
  );
}
