import { useState } from 'react';
import { ArrowRight, Target, Upload } from 'lucide-react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { MACRO_COLORS } from '@/components/diary/MacroPills';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveGoal } from '@/data/goals';
import { useUid } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { macrosFromWeight, PACE_KCAL_PER_KG, type GoalPace } from '@/lib/macroPreset';
import { caloriesFromMacros, num } from '@/lib/nutrition';
import { reportError } from '@/lib/notify';

const ONBOARDED_PREFIX = 'nutrito:onboarded:v1:';

export function isOnboarded(uid: string): boolean {
  try {
    return localStorage.getItem(ONBOARDED_PREFIX + uid) === '1';
  } catch {
    return false;
  }
}

export function markOnboarded(uid: string) {
  try {
    localStorage.setItem(ONBOARDED_PREFIX + uid, '1');
  } catch {
    /* ignore */
  }
}

interface MacroOnboardingProps {
  onDone: () => void;
}

const DEFAULT_WEIGHT = 75;

export function MacroOnboarding({ onDone }: MacroOnboardingProps) {
  const { t } = useI18n();
  const uid = useUid();
  const [, setLocation] = useLocation();

  const [weightKg, setWeightKg] = useState(DEFAULT_WEIGHT);
  const [weightInput, setWeightInput] = useState(String(DEFAULT_WEIGHT));
  const [pace, setPace] = useState<GoalPace>('maintain');
  const [macros, setMacros] = useState(() => macrosFromWeight(DEFAULT_WEIGHT, PACE_KCAL_PER_KG.maintain, 30));
  const [saving, setSaving] = useState(false);

  const kcal = Math.round(caloriesFromMacros(macros));
  const pShare = kcal > 0 ? Math.round(((macros.protein * 4) / kcal) * 100) : 0;
  const cShare = kcal > 0 ? Math.round(((macros.carbs * 4) / kcal) * 100) : 0;
  const fShare = Math.max(0, 100 - pShare - cShare);

  const applyWeightAndPace = (nextWeight: number, nextPace: GoalPace) => {
    const clamped = Math.max(30, Math.min(250, nextWeight));
    setWeightKg(clamped);
    setPace(nextPace);
    setMacros((prev) => macrosFromWeight(clamped, PACE_KCAL_PER_KG[nextPace], prev.fiber));
  };

  const onWeightSlider = (val: number) => {
    setWeightInput(String(val));
    applyWeightAndPace(val, pace);
  };

  const onWeightText = (raw: string) => {
    setWeightInput(raw);
    const parsed = num(raw.replace(',', '.'));
    if (parsed >= 30 && parsed <= 250) {
      applyWeightAndPace(parsed, pace);
    }
  };

  const setMacro = (key: keyof typeof macros, value: number) => {
    const clean = Math.max(0, Math.round(value));
    setMacros((prev) => ({ ...prev, [key]: clean }));
  };

  const handleSave = async () => {
    if (kcal <= 0) return;
    setSaving(true);
    try {
      await saveGoal(uid, {
        protein: macros.protein,
        carbs: macros.carbs,
        fat: macros.fat,
        fiber: macros.fiber,
      });
      markOnboarded(uid);
      toast.success(t('goals.savedToast'));
      onDone();
    } catch (e) {
      reportError(e, t('goals.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    markOnboarded(uid);
    onDone();
  };

  const dials: Array<{
    key: keyof typeof macros;
    label: string;
    color: string;
    min: number;
    max: number;
    step: number;
    hint?: string;
  }> = [
    {
      key: 'protein',
      label: t('macro.protein'),
      color: MACRO_COLORS.protein,
      min: 40,
      max: 300,
      step: 5,
      hint: weightKg > 0 ? `${(macros.protein / weightKg).toFixed(1)} g/kg` : undefined,
    },
    {
      key: 'fat',
      label: t('macro.fat'),
      color: MACRO_COLORS.fat,
      min: 20,
      max: 160,
      step: 5,
      hint: weightKg > 0 ? `${(macros.fat / weightKg).toFixed(1)} g/kg` : undefined,
    },
    {
      key: 'carbs',
      label: t('macro.carbs'),
      color: MACRO_COLORS.carbs,
      min: 20,
      max: 500,
      step: 5,
    },
    {
      key: 'fiber',
      label: t('macro.fiber'),
      color: MACRO_COLORS.fiber,
      min: 20,
      max: 80,
      step: 1,
      hint: t('onboarding.fiberHint'),
    },
  ];

  const paces: Array<{ id: GoalPace; label: string }> = [
    { id: 'cut', label: t('goals.cut') },
    { id: 'maintain', label: t('goals.maintain') },
    { id: 'bulk', label: t('goals.leanBulk') },
  ];

  return (
    <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-md">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-emerald-50 text-primary">
          <Target className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-gray-900">{t('onboarding.title')}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('onboarding.subtitle')}</p>
        </div>
      </div>

      {/* Live Calorie Total + Macro Share Bar */}
      <div className="mt-4 rounded-xl bg-gray-50 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="whitespace-nowrap">
            <span className="text-3xl font-bold tabular-nums text-gray-900">{kcal}</span>{' '}
            <span className="text-xs text-muted-foreground">{t('goals.kcalPerDay')}</span>
          </div>
          <div className="flex flex-none items-center gap-2 whitespace-nowrap text-xs font-medium tabular-nums text-gray-600">
            <span style={{ color: '#16a34a' }}>P {pShare}%</span>
            <span style={{ color: '#2563eb' }}>C {cShare}%</span>
            <span style={{ color: '#ea580c' }}>F {fShare}%</span>
          </div>
        </div>
        <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-gray-200">
          <div style={{ width: `${pShare}%`, background: MACRO_COLORS.protein }} className="transition-all duration-150" />
          <div style={{ width: `${cShare}%`, background: MACRO_COLORS.carbs }} className="transition-all duration-150" />
          <div style={{ width: `${fShare}%`, background: MACRO_COLORS.fat }} className="transition-all duration-150" />
        </div>
      </div>

      {/* Weight + Pace Quick Auto-Fill */}
      <div className="mt-4 rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="onboard-weight" className="text-sm font-semibold text-emerald-950">
            {t('goals.bodyWeight')}
          </label>
          <div className="flex items-center gap-1.5">
            <Input
              id="onboard-weight"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => onWeightText(e.target.value)}
              className="h-9 w-20 bg-white text-right text-base font-semibold tabular-nums"
            />
            <span className="text-sm font-medium text-emerald-900">kg</span>
          </div>
        </div>
        <input
          type="range"
          min={40}
          max={150}
          step={1}
          aria-label={t('goals.bodyWeight')}
          value={Math.max(40, Math.min(150, Math.round(weightKg)))}
          onChange={(e) => onWeightSlider(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-primary"
        />
        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-white/80 p-1 border border-emerald-200/60">
          {paces.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyWeightAndPace(weightKg, item.id)}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                pace === item.id
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-emerald-900/80 hover:bg-emerald-100/60'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Macro Dials */}
      <div className="mt-4 space-y-3.5">
        {dials.map((d) => (
          <div key={d.key} className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                <label htmlFor={`onboard-${d.key}`} className="text-sm font-medium text-gray-800">
                  {d.label}
                </label>
                {d.hint && <span className="text-xs text-muted-foreground">{d.hint}</span>}
              </div>
              <div className="flex items-center gap-1">
                <Input
                  id={`onboard-${d.key}`}
                  inputMode="numeric"
                  value={String(macros[d.key])}
                  onChange={(e) => setMacro(d.key, num(e.target.value))}
                  className="h-8 w-16 text-right text-sm font-semibold tabular-nums"
                />
                <span className="w-4 text-xs text-muted-foreground">g</span>
              </div>
            </div>
            <input
              type="range"
              min={d.min}
              max={d.max}
              step={d.step}
              aria-label={d.label}
              value={Math.max(d.min, Math.min(d.max, macros[d.key]))}
              onChange={(e) => setMacro(d.key, Number(e.target.value))}
              style={{ accentColor: d.color }}
              className="h-2 w-full cursor-pointer"
            />
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="mt-5 space-y-2.5">
        <Button className="h-12 w-full text-base" disabled={saving || kcal <= 0} onClick={handleSave}>
          {t('onboarding.saveBtn')} <ArrowRight className="h-4 w-4" />
        </Button>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <Button type="button" variant="ghost" size="sm" onClick={handleSkip} className="text-xs text-muted-foreground">
            {t('onboarding.skip')}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setLocation('/import')} className="text-xs text-muted-foreground">
            <Upload className="h-3.5 w-3.5" /> {t('menu.importBackup')}
          </Button>
        </div>
      </div>
    </section>
  );
}
