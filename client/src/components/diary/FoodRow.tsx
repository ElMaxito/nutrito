import { memo } from 'react';
import { SquarePen } from 'lucide-react';
import type { FoodLogItem } from '@/data/types';
import { round } from '@/lib/format';
import { MacroPills } from './MacroPills';

export const FoodRow = memo(function FoodRow({ item, onEdit }: { item: FoodLogItem; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-2 py-3">
      <button type="button" onClick={onEdit} className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5 text-left">
        <span className="text-[17px] font-medium leading-snug text-gray-900">{item.name}</span>
        <span className="self-start whitespace-nowrap pt-0.5 text-right text-sm text-muted-foreground tabular-nums">
          {round(item.servingSize, 1)} {item.servingUnit}
        </span>
        <MacroPills calories={item.calories} protein={item.protein} carbs={item.carbs} fat={item.fat} size="sm" />
        <span className="whitespace-nowrap text-right text-sm text-muted-foreground tabular-nums">
          {item.price.toFixed(2)} {item.currency}
        </span>
      </button>
      <button
        type="button"
        onClick={onEdit}
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md border border-input bg-background transition-colors hover:bg-accent"
        aria-label={`Edit ${item.name}`}
      >
        <SquarePen className="h-4 w-4" />
      </button>
    </div>
  );
});
