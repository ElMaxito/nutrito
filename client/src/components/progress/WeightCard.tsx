import { useMemo, useState } from 'react';
import { Plus, Scale, Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { addWeight, deleteWeight } from '@/data/weight';
import { useGoal, useWeights } from '@/hooks/data';
import { useUid } from '@/lib/auth';
import { background } from '@/lib/notify';
import { num } from '@/lib/nutrition';
import { round } from '@/lib/format';
import { ChartTooltip } from './ChartTooltip';

const LINE = '#2c7a7b';

export function WeightCard() {
  const uid = useUid();
  const { logs } = useWeights(90);
  const { effective } = useGoal();
  const [adding, setAdding] = useState(false);
  const current = logs[0]?.weight;
  const target = effective.weightGoal;
  const monthAgo = logs.find((l) => l.date <= Date.now() - 28 * 86_400_000)?.weight;
  const data = useMemo(
    () => [...logs].reverse().map((l) => ({ t: l.date, weight: l.weight })),
    [logs],
  );

  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-md">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Scale className="h-5 w-5 text-primary" /> Weight</h2>
        <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus /> Log</Button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile label="Current" value={current ? `${round(current, 1)} kg` : '–'} />
        <Tile
          label="4 weeks"
          value={current && monthAgo ? `${current - monthAgo > 0 ? '+' : ''}${round(current - monthAgo, 1)} kg` : '–'}
        />
        <Tile label="To target" value={current && target ? `${round(Math.abs(current - target), 1)} kg` : target ? `${target} kg` : '–'} />
      </div>

      {data.length > 1 && (
        <div className="mt-4 h-40" aria-label="Weight over time">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef0f2" />
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={['dataMin - 1', 'dataMax + 1']}
                tickFormatter={(v) => String(Math.round(v))}
                tick={{ fontSize: 11, fill: '#6b7280' }}
                axisLine={false}
                tickLine={false}
                width={40}
              />
              <Tooltip
                cursor={{ stroke: '#9ca3af', strokeDasharray: '3 3' }}
                content={({ active, payload }) =>
                  active && payload?.[0] ? (
                    <ChartTooltip
                      title={new Date(payload[0].payload.t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
                      rows={[{ label: 'Weight', value: `${round(payload[0].payload.weight, 1)} kg`, color: LINE }]}
                    />
                  ) : null
                }
              />
              <Line type="monotone" dataKey="weight" stroke={LINE} strokeWidth={2} dot={data.length < 20 ? { r: 3, fill: LINE } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {logs.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100 text-sm">
          {logs.slice(0, 5).map((l) => (
            <li key={l.id} className="flex items-center justify-between py-1.5">
              <span className="text-muted-foreground">
                {new Date(l.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
              </span>
              <span className="flex items-center gap-2">
                <span className="font-medium tabular-nums">{round(l.weight, 1)} kg</span>
                <button
                  type="button"
                  className="rounded p-1.5 text-muted-foreground hover:bg-red-50 hover:text-destructive"
                  onClick={() => background(deleteWeight(uid, l.id), 'Could not delete entry')}
                  aria-label="Delete entry"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {adding && <LogWeightDialog last={current} onClose={() => setAdding(false)} />}
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-gray-50 p-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function LogWeightDialog({ last, onClose }: { last?: number; onClose: () => void }) {
  const uid = useUid();
  const [weight, setWeight] = useState(last ? String(round(last, 1)) : '');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  });
  const value = num(weight.replace(',', '.'));
  const save = () => {
    if (value <= 0) return;
    background(addWeight(uid, value, new Date(date)), 'Could not save weight');
    toast.success(`Logged ${round(value, 1)} kg`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Log weight</DialogTitle>
          <DialogDescription>Weigh yourself at the same time of day for the most useful trend.</DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            className="h-12 w-32 text-center text-xl font-semibold"
            autoFocus
            onFocus={(e) => e.target.select()}
          />
          <span className="text-lg text-muted-foreground">kg</span>
        </div>
        <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className="h-11" />
        <Button className="h-12 text-base" onClick={save} disabled={value <= 0}>Save</Button>
      </DialogContent>
    </Dialog>
  );
}
