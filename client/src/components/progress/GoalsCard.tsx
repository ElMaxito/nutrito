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
  useEffect(() => {
    setF({
      protein: String(g.protein), carbs: String(g.carbs), fat: String(g.fat), fiber: String(g.fiber),
      weightGoal: g.weightGoal ? String(g.weightGoal) : '',
    });
    // Only initialise once when the editor opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const p = (s: string) => num(s.replace(',', '.'));
  const kcal = caloriesFromMacros({ protein: p(f.protein), carbs: p(f.carbs), fat: p(f.fat) });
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
