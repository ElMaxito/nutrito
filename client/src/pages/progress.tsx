import { useMemo, useState } from 'react';
import { BarChart2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartTooltip } from '@/components/progress/ChartTooltip';
import { GoalsCard } from '@/components/progress/GoalsCard';
import { WeightCard } from '@/components/progress/WeightCard';
import type { Entry } from '@/data/types';
import { useGoal, useRange } from '@/hooks/data';
import { addDays, dayStart, todayKey, type DayKey } from '@/lib/dates';
import { getDefaultCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';

const BAR = '#38b2ac';
const RANGES = [7, 30, 90] as const;

interface DayStat {
  day: DayKey;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  cost: number;
  items: number;
}

function summarize(entries: Entry[] | undefined, lastDay: DayKey, days: number) {
  const byDay = new Map<DayKey, DayStat>();
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(lastDay, -i);
    byDay.set(day, { day, kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, cost: 0, items: 0 });
  }
  const foods = new Map<string, { name: string; count: number; cost: number; kcal: number }>();
  for (const { day, item: f } of entries ?? []) {
    const s = byDay.get(day);
    if (!s) continue;
    s.kcal += f.calories;
    s.protein += f.protein;
    s.carbs += f.carbs;
    s.fat += f.fat;
    s.fiber += f.fiber;
    s.cost += f.price;
    s.items += 1;
    const key = f.foodId || f.name;
    const e = foods.get(key) ?? { name: f.name, count: 0, cost: 0, kcal: 0 };
    e.count += 1;
    e.cost += f.price;
    e.kcal += f.calories;
    foods.set(key, e);
  }
  const series = [...byDay.values()];
  // Today is usually still in progress – leave it out of the averages.
  const complete = series.filter((s) => s.items > 0 && s.day !== todayKey());
  const avg = (k: keyof Omit<DayStat, 'day'>) => (complete.length ? complete.reduce((a, s) => a + s[k], 0) / complete.length : 0);
  const topFoods = [...foods.values()].sort((a, b) => b.count - a.count).slice(0, 5);
  const topCost = [...foods.values()].sort((a, b) => b.cost - a.cost).slice(0, 5);
  return {
    series,
    logged: series.filter((s) => s.items > 0).length,
    completeDays: complete.length,
    avg: { kcal: avg('kcal'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), fiber: avg('fiber'), cost: avg('cost') },
    totalCost: series.reduce((a, s) => a + s.cost, 0),
    topFoods,
    topCost,
    streak: streak(series),
  };
}

function streak(series: DayStat[]) {
  let n = 0;
  for (let i = series.length - 1; i >= 0; i--) {
    if (series[i].items > 0) n++;
    else if (i === series.length - 1) continue; // today not logged yet doesn't break it
    else break;
  }
  return n;
}

export default function ProgressPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(7);
  const today = todayKey();
  const { data, ready } = useRange(addDays(today, -(days - 1)), today);
  const { effective: goal } = useGoal();
  const s = useMemo(() => summarize(data, today, days), [data, today, days]);
  const currency = data?.[0]?.item.currency ?? getDefaultCurrency();

  return (
    <div className="space-y-4">
      <PageHeader icon={BarChart2} title="Progress" />

      <div className="flex gap-1.5" role="tablist" aria-label="Time range">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={days === r}
            onClick={() => setDays(r)}
            className={cn('rounded-full px-4 py-1.5 text-sm', days === r ? 'bg-primary text-primary-foreground' : 'bg-white text-gray-700')}
          >
            {r} days
          </button>
        ))}
      </div>

      {!ready ? (
        <Skeleton className="h-72 rounded-xl bg-white/80" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Avg calories" value={Math.round(s.avg.kcal)} unit="kcal" sub={`goal ${Math.round(goal.calories)}`} />
            <Stat label="Avg protein" value={Math.round(s.avg.protein)} unit="g" sub={`goal ${Math.round(goal.protein)} g`} />
            <Stat label="Avg cost / day" value={s.avg.cost.toFixed(2)} unit={currency} sub={`${s.totalCost.toFixed(2)} ${currency} total`} />
            <Stat label="Days logged" value={s.logged} unit={`/ ${days}`} sub={s.streak > 1 ? `${s.streak}-day streak` : undefined} />
          </div>

          <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-md">
            <h2 className="text-lg font-semibold">Calories per day</h2>
            <p className="mb-2 text-sm text-muted-foreground">Dashed line: your goal of {Math.round(goal.calories)} kcal</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.series} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={days > 30 ? 1 : 2}>
                  <CartesianGrid vertical={false} stroke="#eef0f2" />
                  <XAxis
                    dataKey="day"
                    tickFormatter={(d: DayKey) =>
                      days === 7
                        ? dayStart(d).toLocaleDateString(undefined, { weekday: 'short' })
                        : dayStart(d).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' })
                    }
                    tick={{ fontSize: 11, fill: '#6b7280' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={12}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} width={40} />
                  <Tooltip
                    cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                    content={({ active, payload }) => {
                      const d = payload?.[0]?.payload as DayStat | undefined;
                      if (!active || !d) return null;
                      const diff = Math.round(d.kcal - goal.calories);
                      return (
                        <ChartTooltip
                          title={dayStart(d.day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
                          rows={
                            d.items
                              ? [
                                  { label: 'Calories', value: `${Math.round(d.kcal)} kcal`, color: BAR },
                                  { label: 'vs goal', value: `${diff > 0 ? '+' : ''}${diff} kcal` },
                                  { label: 'Protein', value: `${Math.round(d.protein)} g` },
                                  { label: 'Cost', value: `${d.cost.toFixed(2)} ${currency}` },
                                ]
                              : [{ label: 'Nothing logged', value: '' }]
                          }
                        />
                      );
                    }}
                  />
                  <ReferenceLine y={goal.calories} stroke="#6b7280" strokeDasharray="4 4" ifOverflow="extendDomain" />
                  <Bar dataKey="kcal" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {s.completeDays > 0 && (
            <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-md">
              <h2 className="mb-3 text-lg font-semibold">Average day vs. goal</h2>
              <div className="space-y-2.5">
                {([
                  ['Protein', s.avg.protein, goal.protein, '#63d370'],
                  ['Carbs', s.avg.carbs, goal.carbs, '#58a5f8'],
                  ['Fat', s.avg.fat, goal.fat, '#ff8c42'],
                  ['Fiber', s.avg.fiber, goal.fiber, '#a855f7'],
                ] as const).map(([label, value, target, color]) => (
                  <div key={label} className="flex items-center gap-3 text-sm">
                    <span className="w-14 text-muted-foreground">{label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / target) * 100)}%`, background: color }} />
                    </div>
                    <span className="w-24 text-right tabular-nums">
                      {Math.round(value)} / {Math.round(target)} g
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Based on {s.completeDays} fully logged day{s.completeDays === 1 ? '' : 's'} (today excluded).</p>
            </section>
          )}

          {s.topFoods.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              <TopList title="Most eaten" rows={s.topFoods.map((f) => ({ name: f.name, value: `${f.count}×` }))} />
              <TopList title="Where the money goes" rows={s.topCost.map((f) => ({ name: f.name, value: `${f.cost.toFixed(2)} ${currency}` }))} />
            </div>
          )}
        </>
      )}

      <GoalsCard />
      <WeightCard />
    </div>
  );
}

function Stat({ label, value, unit, sub }: { label: string; value: string | number; unit: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-md">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-2xl font-bold tabular-nums">
        {value} <span className="text-sm font-normal text-muted-foreground">{unit}</span>
      </div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function TopList({ title, rows }: { title: string; rows: Array<{ name: string; value: string }> }) {
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-md">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <ol className="space-y-1.5 text-sm">
        {rows.map((r, i) => (
          <li key={r.name + i} className="flex justify-between gap-3">
            <span className="truncate"><span className="mr-2 text-muted-foreground">{i + 1}.</span>{r.name}</span>
            <span className="whitespace-nowrap font-medium tabular-nums">{r.value}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
