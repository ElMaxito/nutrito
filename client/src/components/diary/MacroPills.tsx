import { cn } from '@/lib/utils';

export const MACRO_COLORS = {
  protein: '#63d370',
  carbs: '#58a5f8',
  fat: '#ff8c42',
  fiber: '#a855f7',
} as const;

const pill = 'rounded px-2 py-0.5 text-sm font-medium leading-6 tabular-nums';
const shadow = { textShadow: '0 1px 2px rgba(0,0,0,0.25)' };

/** "455 kcal [28g] [64g] [8g]" – the compact macro row used across the app. */
export function MacroPills({
  calories, protein, carbs, fat, className, size = 'md',
}: {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const s = size === 'sm' ? 'text-[13px] px-1.5 leading-6' : '';
  return (
    <div className={cn('flex flex-wrap items-center', size === 'sm' ? 'gap-1' : 'gap-1.5', className)}>
      <span className={cn(pill, s, 'border border-gray-300 bg-gray-50 text-gray-700')}>
        {Math.round(calories)} kcal
      </span>
      <span className={cn(pill, s, 'text-white')} style={{ background: MACRO_COLORS.protein, ...shadow }} title="Protein">
        {Math.round(protein)}g
      </span>
      <span className={cn(pill, s, 'text-white')} style={{ background: MACRO_COLORS.carbs, ...shadow }} title="Carbs">
        {Math.round(carbs)}g
      </span>
      <span className={cn(pill, s, 'text-white')} style={{ background: MACRO_COLORS.fat, ...shadow }} title="Fat">
        {Math.round(fat)}g
      </span>
    </div>
  );
}
