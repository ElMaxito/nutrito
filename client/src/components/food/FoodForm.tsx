import { useMemo, useState, type ReactNode } from 'react';
import { Loader2, ScanLine, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveFood, type FoodDraft } from '@/data/foods';
import { lookupBarcode, offToDraft } from '@/data/openFoodFacts';
import type { FoodItem } from '@/data/types';
import { useFoods } from '@/hooks/data';
import { getDefaultCurrency, rememberCurrency } from '@/lib/currency';
import { caloriesFromMacros, num } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import { round } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BarcodeScanner } from './BarcodeScanner';

type Fields = Record<
  'barcode' | 'name' | 'brand' | 'totalWeight' | 'price' | 'currency' | 'store' | 'servingSize' |
  'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium',
  string
>;

const str = (n: number | undefined) => (n === undefined || n === null || !Number.isFinite(n) ? '' : String(round(n, 2)));
const parse = (s: string) => num(s.replace(',', '.'));

function toFields(f?: Partial<FoodDraft> | null): Fields {
  const n = f?.nutritionalInfo;
  return {
    barcode: f?.barcode ?? '',
    name: f?.name ?? '',
    brand: f?.brand ?? '',
    totalWeight: f?.totalWeight ? str(f.totalWeight) : '',
    price: f?.price?.amount ? str(f.price.amount) : '',
    currency: f?.price?.currency || getDefaultCurrency(),
    store: f?.price?.store ?? '',
    servingSize: str(f?.servingSize ?? 100),
    calories: n ? str(n.calories) : '',
    protein: n ? str(n.protein) : '',
    carbs: n ? str(n.carbs) : '',
    fat: n ? str(n.fat) : '',
    fiber: n ? str(n.fiber) : '',
    sugar: n ? str(n.sugar) : '',
    sodium: n ? str(n.sodium) : '',
  };
}

/**
 * Create or edit a food. Nutrition is entered per 100 g, the price for the
 * whole package – exactly as printed on the label.
 */
export function FoodForm({
  existing, prefill, onSaved, onCancel, onDelete, submitLabel = 'Save',
}: {
  existing?: FoodItem | null;
  prefill?: Partial<FoodDraft> | null;
  onSaved: (food: FoodItem) => void;
  onCancel: () => void;
  /** Shows a Delete button when editing an existing item. */
  onDelete?: (food: FoodItem) => void;
  submitLabel?: string;
}) {
  const { foods } = useFoods();
  const [editing, setEditing] = useState<FoodItem | null>(existing ?? null);
  const [f, setF] = useState<Fields>(() => toFields(existing ?? prefill));
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [key]: e.target.value }));

  const macroKcal = caloriesFromMacros({ protein: parse(f.protein), carbs: parse(f.carbs), fat: parse(f.fat) });
  const costPer100 = parse(f.totalWeight) > 0 ? (parse(f.price) / parse(f.totalWeight)) * 100 : null;
  const errors = useMemo(
    () => ({
      name: !f.name.trim(),
      calories: f.calories.trim() === '' && macroKcal === 0,
    }),
    [f.name, f.calories, macroKcal],
  );

  const applyBarcode = async (code: string) => {
    setScanning(false);
    setF((p) => ({ ...p, barcode: code }));
    const known = foods.find((x) => x.barcode === code);
    if (known) {
      toast.info(`${known.name} is already in your items – editing it`);
      setEditing(known);
      setF(toFields(known));
      return;
    }
    setLooking(true);
    try {
      const product = await lookupBarcode(code);
      if (product) {
        setF((p) => ({ ...toFields(offToDraft(product)), price: p.price, store: p.store, currency: p.currency }));
        toast.success('Filled in from Open Food Facts – check the values and add a price');
      } else {
        toast.info('Product not found in Open Food Facts – please fill it in');
      }
    } catch {
      toast.error('Could not reach Open Food Facts');
    } finally {
      setLooking(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.name || errors.calories) {
      setShowErrors(true);
      return;
    }
    const barcode = editing?.barcode || f.barcode.trim() || `manual-${Date.now()}`;
    const previous = editing ?? foods.find((x) => x.barcode === barcode) ?? null;
    const draft: FoodDraft = {
      barcode,
      name: f.name.trim(),
      brand: f.brand.trim(),
      servingSize: parse(f.servingSize) || 100,
      servingUnit: previous?.servingUnit || 'g',
      totalWeight: parse(f.totalWeight),
      price: {
        amount: parse(f.price),
        currency: f.currency.trim().toUpperCase() || getDefaultCurrency(),
        store: f.store.trim(),
        date: previous && previous.price.amount === parse(f.price) ? previous.price.date : Date.now(),
      },
      nutritionalInfo: {
        calories: f.calories.trim() === '' ? round(macroKcal) : parse(f.calories),
        protein: parse(f.protein),
        carbs: parse(f.carbs),
        fat: parse(f.fat),
        fiber: parse(f.fiber),
        sugar: parse(f.sugar),
        sodium: parse(f.sodium),
      },
      source: prefill?.source ?? previous?.source ?? (f.barcode ? 'api' : 'manual'),
      ...(prefill?.openFoodFactsId || previous?.openFoodFactsId
        ? { openFoodFactsId: prefill?.openFoodFactsId || previous?.openFoodFactsId }
        : {}),
    };
    rememberCurrency(draft.price.currency);
    const { food, saved } = saveFood(draft);
    background(saved, 'Could not save the item');
    toast.success(previous ? `${food.name} updated` : `${food.name} saved to your items`);
    onSaved(food);
  };

  if (scanning) return <BarcodeScanner onDetected={applyBarcode} onCancel={() => setScanning(false)} />;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {!editing && (
        <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setScanning(true)} disabled={looking}>
          {looking ? <Loader2 className="animate-spin" /> : <ScanLine />}
          {looking ? 'Looking up product…' : f.barcode ? `Barcode ${f.barcode} · scan again` : 'Scan barcode to fill in'}
        </Button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" className="col-span-2" error={showErrors && errors.name ? 'Required' : undefined}>
          <Input value={f.name} onChange={set('name')} autoComplete="off" />
        </Field>
        <Field label="Brand">
          <Input value={f.brand} onChange={set('brand')} autoComplete="off" />
        </Field>
        <Field label="Portion (g)" hint="default amount">
          <Input inputMode="decimal" value={f.servingSize} onChange={set('servingSize')} />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Price</legend>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Package price">
            <Input inputMode="decimal" value={f.price} onChange={set('price')} placeholder="0.00" />
          </Field>
          <Field label="Package (g)">
            <Input inputMode="decimal" value={f.totalWeight} onChange={set('totalWeight')} placeholder="500" />
          </Field>
          <Field label="Currency">
            <Input value={f.currency} onChange={set('currency')} maxLength={3} className="uppercase" />
          </Field>
          <Field label="Store" className="col-span-3">
            <Input value={f.store} onChange={set('store')} autoComplete="off" />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          {costPer100 !== null
            ? `= ${costPer100.toFixed(2)} ${f.currency || getDefaultCurrency()} per 100 g`
            : 'Add price and package size to track what you spend.'}
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="flex w-full items-center justify-between text-sm font-semibold">
          Nutrition <span className="rounded bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">per 100 g</span>
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Calories" error={showErrors && errors.calories ? 'Required' : undefined}>
            <Input
              inputMode="decimal"
              value={f.calories}
              onChange={set('calories')}
              placeholder={macroKcal ? String(round(macroKcal)) : 'kcal'}
            />
          </Field>
          <Field label="Protein (g)"><Input inputMode="decimal" value={f.protein} onChange={set('protein')} /></Field>
          <Field label="Carbs (g)"><Input inputMode="decimal" value={f.carbs} onChange={set('carbs')} /></Field>
          <Field label="Fat (g)"><Input inputMode="decimal" value={f.fat} onChange={set('fat')} /></Field>
          <Field label="Fiber (g)"><Input inputMode="decimal" value={f.fiber} onChange={set('fiber')} /></Field>
          <Field label="Sugar (g)"><Input inputMode="decimal" value={f.sugar} onChange={set('sugar')} /></Field>
          <Field label="Sodium (mg)"><Input inputMode="decimal" value={f.sodium} onChange={set('sodium')} /></Field>
        </div>
        {f.calories.trim() === '' && macroKcal > 0 && (
          <p className="text-xs text-muted-foreground">Calories will be calculated from the macros ({round(macroKcal)} kcal).</p>
        )}
      </fieldset>

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" className="h-12" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="h-12 flex-1 text-base">
          {submitLabel}
        </Button>
      </div>
      {editing && onDelete && (
        <Button type="button" variant="ghost" className="h-10 w-full text-destructive hover:text-destructive" onClick={() => onDelete(editing)}>
          <Trash2 /> Delete item
        </Button>
      )}
    </form>
  );
}

function Field({ label, hint, error, className, children }: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  // Wrapping <label> associates the text with the input for screen readers.
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {error ? <span className="text-destructive">{error}</span> : hint && <span className="font-normal">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
