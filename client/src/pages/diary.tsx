import { useCallback, useState } from 'react';
import { Sparkles, Target, Upload } from 'lucide-react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { DailySummary } from '@/components/diary/DailySummary';
import { DateNavigation } from '@/components/diary/DateNavigation';
import { EntryEditor } from '@/components/diary/EntryEditor';
import { isOnboarded, MacroOnboarding } from '@/components/diary/MacroOnboarding';
import { MealSection } from '@/components/diary/MealSection';
import { SaveMealDialog } from '@/components/diary/SaveMealDialog';
import { FoodPicker } from '@/components/food/FoodPicker';
import { PreviousMealsDialog } from '@/components/diary/PreviousMeals';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MEAL_TYPES, type MealType } from '@/data/types';
import { useDay, useFoods, useGoal, type MealEntry } from '@/hooks/data';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { setSelectedDay, useSelectedDay } from '@/hooks/useSelectedDay';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addDays, daysBetween, formatDayShort, weekdayShort } from '@/lib/dates';
import { createVeganStarterPack } from '@/lib/demoSeed';
import { mealLabel, useI18n } from '@/lib/i18n';
import { invalidate, resetLive } from '@/lib/liveStore';
import { reportError } from '@/lib/notify';
import { useSwipe } from '@/lib/useSwipe';

export default function DiaryPage() {
  const { lang, t } = useI18n();
  const day = useSelectedDay();
  const { view, ready } = useDay(day);
  const { foods, ready: foodsReady } = useFoods();
  const { effective: goals, isDefault: goalIsDefault, ready: goalReady } = useGoal();
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const actions = useDiaryActions();

  const [picker, setPicker] = useState<{ mealType: MealType; mode: 'search' | 'scan' } | null>(null);
  const [editing, setEditing] = useState<{ entry: MealEntry; mealType: MealType } | null>(null);
  const [saving, setSaving] = useState<MealType | null>(null);
  const [previous, setPrevious] = useState<MealType | null>(null);
  const [loadingStarter, setLoadingStarter] = useState(false);
  const [onboardDismissed, setOnboardDismissed] = useState(() => (user ? isOnboarded(user.id) : true));

  const showOnboarding =
    goalReady &&
    goalIsDefault &&
    !onboardDismissed &&
    user?.authMode !== 'demo' &&
    ready &&
    view.nutrition.calories === 0;

  const swipe = useSwipe((dir) => setSelectedDay(addDays(day, dir === 'left' ? 1 : -1)));

  // Stable callbacks keep the memoized meal sections from re-rendering.
  const onAdd = useCallback((mealType: MealType, mode: 'search' | 'scan' = 'search') => setPicker({ mealType, mode }), []);
  const onEdit = useCallback((entry: MealEntry, mealType: MealType) => setEditing({ entry, mealType }), []);

  const isFreshEmpty =
    ready &&
    foodsReady &&
    foods.length === 0 &&
    view.nutrition.calories === 0 &&
    user?.authMode !== 'demo';

  const loadStarter = async () => {
    setLoadingStarter(true);
    try {
      const pack = createVeganStarterPack(Date.now(), lang);
      await post('/import', { foods: pack.foods, meals: pack.meals });
      resetLive();
      invalidate(() => true);
      toast.success(t('menu.starterLoaded', { foods: pack.foods.length, meals: pack.meals.length }));
    } catch (e) {
      reportError(e, t('menu.starterFailed'));
    } finally {
      setLoadingStarter(false);
    }
  };

  if (showOnboarding) {
    return <MacroOnboarding onDone={() => setOnboardDismissed(true)} />;
  }

  return (
    <div {...swipe} className="min-h-full">
      {ready ? (
        <DailySummary nutrition={view.nutrition} cost={view.cost} currency={view.currency} goals={goals} />
      ) : (
        <Skeleton className="h-[180px] rounded-xl bg-white/70" />
      )}

      {isFreshEmpty && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
          <div className="font-semibold text-gray-900">{t('diary.quickStartTitle')}</div>
          <p className="mt-1 text-sm text-muted-foreground">
            {user?.authMode === 'local' ? t('diary.quickStartLocal') : t('diary.quickStartRemote')}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={loadStarter} disabled={loadingStarter}>
              <Sparkles className="h-4 w-4" />
              {loadingStarter ? t('diary.loading') : t('menu.loadStarter')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setLocation('/import')}>
              <Upload className="h-4 w-4" /> {t('menu.importBackup')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLocation('/stats')}>
              <Target className="h-4 w-4" /> {t('diary.setGoal')}
            </Button>
          </div>
        </div>
      )}

      <DateNavigation day={day} onChange={setSelectedDay} />

      <div className="space-y-4">
        {MEAL_TYPES.map((mealType) =>
          ready ? (
            <MealSection
              key={mealType}
              day={day}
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
            const label = ago === 1 ? t('date.yesterday').toLowerCase() : ago < 7 ? weekdayShort(meal.day, lang) : formatDayShort(meal.day);
            actions.addPastMeal(day, previous, meal.entries, label);
            setPrevious(null);
          }}
        />
      )}

      <SaveMealDialog
        open={saving !== null}
        defaultName={saving ? `${mealLabel(saving, lang)} ${formatDayShort(day)}` : ''}
        itemCount={saving ? view.meals[saving].entries.length : 0}
        onClose={() => setSaving(null)}
        onSave={(name, shared) => saving && actions.saveAsMeal(name, view.meals[saving].entries, shared)}
      />
    </div>
  );
}
