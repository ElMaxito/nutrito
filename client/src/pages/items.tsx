import { useDeferredValue, useMemo, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/PageHeader';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FoodForm } from '@/components/food/FoodForm';
import { deleteFood, searchFoods } from '@/data/foods';
import type { FoodItem } from '@/data/types';
import { useFoods, useRecentFoods } from '@/hooks/data';
import { background } from '@/lib/notify';
import { cn } from '@/lib/utils';

type Sort = 'recent' | 'name';

export default function ItemsPage() {
  const { foods, ready } = useFoods();
  const { recent } = useRecentFoods();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [editing, setEditing] = useState<FoodItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<FoodItem | null>(null);
  const q = useDeferredValue(query.trim());

  const shown = useMemo(() => {
    const order = new Map(recent.map((r, i) => [r.food.barcode, i]));
    const rank = (f: FoodItem) => (order.has(f.barcode) ? 1000 - order.get(f.barcode)! : 0);
    if (q) return searchFoods(foods, q, rank);
    if (sort === 'name') return foods;
    return [...foods].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
  }, [foods, recent, q, sort]);

  const missingPrice = foods.filter((f) => !(f.price.amount > 0 && f.totalWeight > 0)).length;

  return (
    <div>
      <PageHeader icon={Package} title="Items" action={<Button onClick={() => setEditing('new')}><Plus /> New item</Button>} />

      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${foods.length} items…`}
            className="h-11 bg-white pl-9 text-base"
          />
        </div>
      </div>

      {!q && (
        <div className="mb-3 flex items-center gap-1.5 text-sm">
          {(['recent', 'name'] as Sort[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSort(s)}
              className={cn('rounded-full px-3 py-1', sort === s ? 'bg-primary text-primary-foreground' : 'bg-white text-gray-700')}
            >
              {s === 'recent' ? 'Recently used' : 'A–Z'}
            </button>
          ))}
          {missingPrice > 0 && <span className="ml-auto text-xs text-muted-foreground">{missingPrice} without price</span>}
        </div>
      )}

      {!ready ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-xl bg-white/80" />)}</div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed bg-white/60 p-10 text-center text-sm text-muted-foreground">
          {q ? `No item matches “${q}”.` : 'No items yet. Scan a barcode to add your first one.'}
        </div>
      ) : (
        <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-100 bg-white shadow-md">
          {shown.map((food) => {
            const priced = food.price.amount > 0 && food.totalWeight > 0;
            const pDensity = food.nutritionalInfo.calories > 0
              ? (food.nutritionalInfo.protein / food.nutritionalInfo.calories) * 100
              : 0;
            return (
              <button
                key={food.barcode}
                type="button"
                onClick={() => setEditing(food)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{food.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {[
                      food.brand,
                      food.totalWeight > 0 && `${food.totalWeight} g`,
                      food.nutritionalInfo.protein > 0 && `${Math.round(food.nutritionalInfo.protein)}g P`,
                      pDensity >= 7 && `${pDensity.toFixed(1)}g/100kcal`,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="whitespace-nowrap text-right text-sm tabular-nums">
                  <span className="block">{Math.round(food.nutritionalInfo.calories)} kcal</span>
                  <span className={cn('block', priced ? 'text-muted-foreground' : 'text-amber-600')}>
                    {priced ? `${food.price.amount.toFixed(2)} ${food.price.currency}` : 'no price'}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {editing && (
        <Dialog open onOpenChange={(o) => !o && setEditing(null)}>
          <DialogContent className="sm:max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
            <DialogHeader className="text-left">
              <DialogTitle>{editing === 'new' ? 'New item' : 'Edit item'}</DialogTitle>
              <DialogDescription>
                Nutrition per 100 g, price for the whole package. Changes apply to future diary entries.
              </DialogDescription>
            </DialogHeader>
            <FoodForm
              existing={editing === 'new' ? null : editing}
              onSaved={() => setEditing(null)}
              onCancel={() => setEditing(null)}
              onDelete={(food) => setRemoving(food)}
            />
          </DialogContent>
        </Dialog>
      )}

      <ConfirmDialog
        open={!!removing}
        title={removing ? `Delete “${removing.name}”?` : ''}
        description="Remove from your product catalog? Past diary entries are not affected."
        confirmLabel="Delete item"
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          background(deleteFood(removing.barcode), 'Could not delete the item');
          toast.success(`${removing.name} deleted`);
          setEditing(null);
        }}
      />
    </div>
  );
}
