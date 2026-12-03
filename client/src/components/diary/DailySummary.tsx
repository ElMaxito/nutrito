import { memo } from 'react';
import type { NutritionTotals } from '@/data/types';
import { formatPrice } from '@/lib/currency';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { MACRO_COLORS } from './MacroPills';

interface Goals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

const RADIUS = 85;
const STROKE = 11;
const W = RADIUS * 2 + STROKE;
const H = RADIUS + STROKE;
const CY = H - STROKE / 2;
const ARC = `M ${STROKE / 2},${CY} A ${RADIUS},${RADIUS} 0 0 1 ${W - STROKE / 2},${CY}`;
const HALF = Math.PI * RADIUS;
const pct = (value: number, goal: number) => (goal > 0 ? Math.min(100, (value / goal) * 100) : 0);
const textShadow = { textShadow: '0 1px 2px rgba(0,0,0,0.4)' };

export const DailySummary = memo(function DailySummary({
  nutrition, cost, currency, goals,
}: {
  nutrition: NutritionTotals;
  cost: number;
  currency: string;
  goals: Goals;
}) {
  const { t } = useI18n();
  const consumed = Math.round(nutrition.calories);
  const remaining = Math.round(goals.calories - nutrition.calories);
  const over = remaining < 0;
  const offset = HALF - (HALF * pct(consumed, goals.calories)) / 100;

  const macros = [
    { name: t('macro.protein'), value: nutrition.protein, goal: goals.protein, color: MACRO_COLORS.protein },
    { name: t('macro.carbs'), value: nutrition.carbs, goal: goals.carbs, color: MACRO_COLORS.carbs },
    { name: t('macro.fat'), value: nutrition.fat, goal: goals.fat, color: MACRO_COLORS.fat },
  ];
  const others = [
    { id: 'fiber', label: t('macro.fiber'), value: `${Math.round(nutrition.fiber)}g`, hint: t('summary.goalHint', { n: goals.fiber }) },
    { id: 'sugar', label: t('macro.sugar'), value: `${Math.round(nutrition.sugar)}g` },
    { id: 'cost', label: t('macro.cost'), value: formatPrice(cost, currency) },
  ];

  return (
    <section className="relative isolate overflow-hidden rounded-xl shadow-xl" aria-label={t('summary.aria')}>
      {/* Decorative background: pre-blurred image + tint (cheaper than backdrop-filter) */}
      <img
        src="/foodsbg.jpg"
        alt=""
        aria-hidden
        decoding="async"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover blur-[3px]"
      />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-white/60" aria-hidden />

      <div className="flex items-center justify-between gap-2 p-3 sm:gap-3 sm:p-4">
        <div className="flex w-[84px] flex-shrink-0 flex-col gap-2.5 sm:w-[96px]">
          {macros.map((m) => (
            <div key={m.name} className="rounded-md border border-white/20 p-1.5 shadow-sm" style={{ background: m.color }}>
              <div className="truncate text-sm font-medium text-white" style={textShadow}>{m.name}</div>
              <div className="mb-1 text-base leading-tight text-white tabular-nums" style={textShadow}>
                {Math.round(m.value)}/{Math.round(m.goal)}g
              </div>
              <div className="h-1.5 overflow-hidden rounded-full border border-black/20 bg-white/30">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-700 ease-out"
                  style={{ width: `${pct(m.value, m.goal)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="relative flex min-w-[140px] flex-1 flex-col items-center justify-center">
          <div className="relative aspect-[1.7/1] w-full max-w-[210px]">
            <svg
              className="absolute inset-0 h-full w-full overflow-visible"
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={t('summary.ofKcal', { consumed, goal: goals.calories })}
            >
              <path d={ARC} fill="none" stroke="#f3f4f6" strokeWidth={STROKE} strokeLinecap="round" />
              <path
                d={ARC}
                fill="none"
                stroke={over ? '#f87171' : '#4fd1c5'}
                strokeWidth={STROKE}
                strokeLinecap="round"
                strokeDasharray={HALF}
                style={{ strokeDashoffset: offset, transition: 'stroke-dashoffset 0.9s cubic-bezier(.25,.46,.45,.94), stroke .3s' }}
              />
              <text x={W / 2} y={CY - RADIUS * 0.15} textAnchor="middle" dominantBaseline="middle" fontWeight="bold" fontSize="36px" fill="#111827">
                {consumed}
                <tspan fontSize="14px" fontWeight="500" fill="#4b5563" dx="4" dy="2">kcal</tspan>
              </text>
              <text
                x={W / 2}
                y={CY + 12}
                textAnchor="middle"
                dominantBaseline="hanging"
                fontSize="12px"
                fill={over ? '#dc2626' : '#4b5563'}
                fontWeight={over ? 600 : 400}
              >
                {over ? t('summary.over', { n: -remaining }) : t('summary.remaining', { n: remaining })}
              </text>
            </svg>
          </div>
        </div>

        <div className="flex w-[84px] flex-shrink-0 flex-col gap-1.5 sm:w-[96px]">
          {others.map((o) => (
            <div key={o.id} title={o.hint} className="rounded-md border border-white/20 bg-white/75 p-1.5 text-center shadow-sm">
              <p className="truncate text-sm font-medium text-gray-700">{o.label}</p>
              <p className={cn('font-medium leading-tight text-gray-800 tabular-nums', o.id === 'cost' ? 'text-sm' : 'text-base')}>
                {o.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});
