import { useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, MoreVertical, Pencil, Plus, Search, Trash2, UtensilsCrossed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PageHeader } from '@/components/PageHeader';
import { MacroPills } from '@/components/diary/MacroPills';
import { MealEditor } from '@/components/meals/MealEditor';
import { deleteMeal } from '@/data/meals';
import { fold } from '@/data/foods';
import { MEAL_LABELS, MEAL_TYPES, mealForTime, type Meal, type MealType } from '@/data/types';
import { useMeals } from '@/hooks/data';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { useSelectedDay } from '@/hooks/useSelectedDay';
import { useUid } from '@/lib/auth';
import { formatDayShort, relativeDayLabel } from '@/lib/dates';
import { background } from '@/lib/notify';
import { nutritionFor } from '@/lib/nutrition';
import { round } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function MealsPage() {
  const uid = useUid();
  const { meals, ready } = useMeals();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Meal | 'new' | null>(null);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [deleting, setDeleting] = useState<Meal | null>(null);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    return q ? meals.filter((m) => fold(`${m.name} ${m.description}`).includes(q)) : meals;
  }, [meals, query]);

  return (
    <div>
      <PageHeader
        icon={UtensilsCrossed}
        title="Meals"
        action={<Button onClick={() => setEditing('new')}><Plus /> New meal</Button>}
      />

      {meals.length > 5 && (
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search meals…" className="h-11 bg-white pl-9" />
        </div>
      )}

      {!ready ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-xl bg-white/80" />)}</div>
      ) : meals.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed bg-white/60 p-10 text-center">
          <UtensilsCrossed className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="mb-1 font-medium">No meals yet</p>
          <p className="mb-4 text-sm text-muted-foreground">
            Save meals you eat often and add them to your diary with one tap. Tip: the bookmark button on a diary meal saves it here.
          </p>
          <Button onClick={() => setEditing('new')}><Plus /> Create a meal</Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              onAdd={() => setAdding(meal)}
              onEdit={() => setEditing(meal)}
              onDelete={() => setDeleting(meal)}
            />
          ))}
        </div>
      )}

      {editing && <MealEditor meal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {adding && <AddToDiaryDialog meal={adding} onClose={() => setAdding(null)} />}
      <ConfirmDialog
        open={deleting !== null}
        title={`Delete "${deleting?.name}"?`}
        description="The meal preset is removed. Your diary is not affected."
        onConfirm={() => deleting && background(deleteMeal(uid, deleting.id), 'Could not delete meal')}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function MealCard({ meal, onAdd, onEdit, onDelete }: { meal: Meal; onAdd: () => void; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const n = meal.totalNutrition;
  return (
    <div className="rounded-xl border border-gray-100 bg-white shadow-md">
      <div className="flex items-start gap-2 p-4 pb-2">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <h3 className="text-lg font-semibold leading-snug">{meal.name}</h3>
          {meal.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{meal.description}</p>}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="More actions">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex items-center justify-between gap-2 px-4">
        <MacroPills calories={n.calories} protein={n.protein} carbs={n.carbs} fat={n.fat} size="sm" />
        <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
          {meal.totalCost.amount.toFixed(2)} {meal.totalCost.currency}
        </span>
      </div>

      {open && (
        <ul className="mx-4 mt-3 divide-y divide-gray-100 rounded-lg bg-gray-50 text-sm">
          {meal.foods.map(({ food, quantity }, i) => (
            <li key={i} className="flex justify-between gap-2 px-3 py-2">
              <span className="truncate">{food.name}</span>
              <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                {round(quantity, 1)} {food.servingUnit} · {Math.round(nutritionFor(food, quantity).calories)} kcal
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center gap-2 p-4 pt-3">
        <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-1 text-sm text-muted-foreground">
          {meal.foods.length} item{meal.foods.length === 1 ? '' : 's'}
          <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
        </button>
        <Button className="ml-auto" size="sm" onClick={onAdd}>
          <CalendarPlus /> Add to diary
        </Button>
      </div>
    </div>
  );
}

function AddToDiaryDialog({ meal, onClose }: { meal: Meal; onClose: () => void }) {
  const day = useSelectedDay();
  const actions = useDiaryActions();
  const [mealType, setMealType] = useState<MealType>(mealForTime());
  const dayLabel = relativeDayLabel(day) ?? formatDayShort(day);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Add “{meal.name}”</DialogTitle>
          <DialogDescription>
            To your diary for <span className="font-medium text-foreground">{dayLabel}</span>. Change the day on the Diary tab.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {MEAL_TYPES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMealType(m)}
              className={cn(
                'rounded-lg border px-3 py-3 text-base transition-colors',
                m === mealType ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-gray-50',
              )}
            >
              {MEAL_LABELS[m]}
            </button>
          ))}
        </div>
        <Button
          className="h-12 text-base"
          onClick={() => {
            actions.addMeal(day, mealType, meal);
            onClose();
          }}
        >
          Add to {MEAL_LABELS[mealType]}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
