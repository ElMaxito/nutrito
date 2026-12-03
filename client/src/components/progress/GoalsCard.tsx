import { useEffect, useState } from 'react';
import { Pencil, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MACRO_COLORS } from '@/components/diary/MacroPills';
import { saveGoal } from '@/data/goals';
import { useGoal } from '@/hooks/data';
import { useUid } from '@/lib/auth';
import { caloriesFromMacros, num } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import { toast } from 'sonner';

export function GoalsCard() {
  const { effective: g, isDefault } = useGoal();
  const [editing, setEditing] = useState(false);
  const items = [
    { label: 'Protein', value: g.protein, color: MACRO_COLORS.protein },
    { label: 'Carbs', value: g.carbs, color: MACRO_COLORS.carbs },
    { label: 'Fat', value: g.fat, color: MACRO_COLORS.fat },
    { label: 'Fiber', value: g.fiber, color: MACRO_COLORS.fiber },
  ];
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-md">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Target className="h-5 w-5 text-primary" /> Daily goals</h2>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil /> Edit</Button>
      </div>
      {isDefault && (
        <p className="mb-3 rounded-md bg-amber-50 p-2 text-sm text-amber-800">You haven't set goals yet – these are defaults.</p>
      )}
      <div className="flex items-baseline gap-1.5">
        <span className="text-3xl font-bold tabular-nums">{Math.round(g.calories)}</span>
        <span className="text-muted-foreground">kcal per day</span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {items.map((i) => (
          <div key={i.label} className="rounded-lg border p-2 text-center" style={{ borderColor: `${i.color}55`, background: `${i.color}14` }}>
            <div className="text-xs font-medium text-gray-600">{i.label}</div>
            <div className="text-lg font-semibold tabular-nums">{Math.round(i.value)}g</div>
          </div>
        ))}
      </div>
      {editing && <GoalEditor onClose={() => setEditing(false)} />}
    </section>
  );
}

function GoalEditor({ onClose }: { onClose: () => void }) {
  const uid = useUid();
  const { effective: g } = useGoal();
  const [f, setF] = useState({ protein: '', carbs: '', fat: '', fiber: '', weightGoal: '' });
  const [bodyWeight, setBodyWeight] = useState('');
  useEffect(() => {
    setF({
      protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat), fiber: String(g.fiber),
      weightGoal: g.weightGoal ? String(g.weightGoal) : '',
    });
    if (g.weightGoal) setBodyWeight(String(g.weightGoal));
    // Only initialise once when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const p = (s: string) => num(s.replace(',', '.'));
  const kcal = caloriesFromMacros({ protein: p(f.protein), carbs: p(f.carbs), fat: p(f.fat) });
  const applyProteinPreset = (kcalPerKg: number) => {
    const kg = p(bodyWeight);
    if (kg < 30 || kg > 250) return;
    const protein = Math.round(kg * 2);
    const totalKcal = Math.round(kg * kcalPerKg);
    const fat = Math.round(kg * 0.8);
    const carbs = Math.max(50, Math.round((totalKcal - protein * 4 - fat * 9) / 4));
    const fiber = Math.max(30, Math.round((totalKcal / 1000) * 18));
    setF((prev) => ({
      ...prev,
      protein: String(protein),
      carbs: String(carbs),
      fat: String(fat),
      fiber: String(fiber),
    }));
  };
  const field = (key: keyof typeof f, label: string, unit: string) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <Input inputMode="decimal" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} className="h-11 text-base" />
        <span className="w-6 text-sm text-muted-foreground">{unit}</span>
      </div>
    </label>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader className="text-left">
          <DialogTitle>Daily goals</DialogTitle>
          <DialogDescription>Calories are calculated from your macros (4 / 4 / 9 kcal per gram).</DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 space-y-2">
          <div className="text-xs font-medium text-emerald-900">Quick 2g/kg protein preset</div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              inputMode="decimal"
              placeholder="Body weight (kg)"
              value={bodyWeight}
              onChange={(e) => setBodyWeight(e.target.value)}
              className="h-9 w-36 bg-white text-sm"
            />
            <Button type="button" variant="outline" size="sm" className="h-9 bg-white text-xs" onClick={() => applyProteinPreset(26)}>
              Cut
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9 bg-white text-xs" onClick={() => applyProteinPreset(31)}>
              Maintain
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9 bg-white text-xs" onClick={() => applyProteinPreset(35)}>
              Lean bulk
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field('protein', 'Protein', 'g')}
          {field('carbs', 'Carbs', 'g')}
          {field('fat', 'Fat', 'g')}
          {field('fiber', 'Fiber', 'g')}
          {field('weightGoal', 'Target weight (optional)', 'kg')}
        </div>
        <div className="rounded-lg bg-muted p-3 text-center">
          <span className="text-2xl font-bold tabular-nums">{Math.round(kcal)}</span> <span className="text-muted-foreground">kcal per day</span>
        </div>
        <Button
          className="h-12 text-base"
          disabled={kcal <= 0}
          onClick={() => {
            background(
              saveGoal(uid, { protein: p(f.protein), carbs: p(f.carbs), fat: p(f.fat), fiber: p(f.fiber), weightGoal: p(f.weightGoal) || undefined }),
              'Could not save goals',
            );
            toast.success('Goals saved');
            onClose();
          }}
        >
          Save goals
        </Button>
      </DialogContent>
    </Dialog>
  );
}
