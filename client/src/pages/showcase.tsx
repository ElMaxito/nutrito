import { useMemo, useState } from 'react';
import {
  ArrowRight, BarChart2, CalendarDays, Check, Cloud, ExternalLink, Github, HardDrive,
  Lock, Package, RotateCcw, Shield, Smartphone, Sparkles, UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatPrice } from '@/lib/currency';
import { createVeganStarterPack } from '@/lib/demoSeed';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { persistLocalMode } from '@/lib/runtimeMode';

const REPO_URL = 'https://github.com/ElMaxito/nutrito';
const DEPLOY_URL = `https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(REPO_URL)}`;

const DEMO_TABS: ReadonlyArray<{ id: 'diary' | 'meals' | 'stats' | 'food'; labelKey: TranslationKey; path: string; icon: typeof CalendarDays }> = [
  { id: 'diary', labelKey: 'nav.diary', path: '/diary', icon: CalendarDays },
  { id: 'meals', labelKey: 'nav.meals', path: '/meals', icon: UtensilsCrossed },
  { id: 'stats', labelKey: 'nav.progress', path: '/stats', icon: BarChart2 },
  { id: 'food', labelKey: 'nav.items', path: '/food', icon: Package },
];

export default function ShowcasePage() {
  const { lang, setLang, t } = useI18n();
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const [demoTab, setDemoTab] = useState<(typeof DEMO_TABS)[number]['id']>('diary');
  const [demoRev, setDemoRev] = useState(0);
  const [weightKg, setWeightKg] = useState(75);

  const starterMeals = useMemo(() => createVeganStarterPack(Date.now(), lang).meals, [lang]);
  const proteinTarget = Math.round(weightKg * 2);
  const sampleMeals = starterMeals.slice(0, 3);
  const sampleTotals = useMemo(
    () =>
      sampleMeals.reduce(
        (acc, m) => ({
          protein: acc.protein + m.totalNutrition.protein,
          calories: acc.calories + m.totalNutrition.calories,
          fiber: acc.fiber + m.totalNutrition.fiber,
          cost: acc.cost + m.totalCost.amount,
        }),
        { protein: 0, calories: 0, fiber: 0, cost: 0 },
      ),
    [sampleMeals],
  );

  const activePath = DEMO_TABS.find((tab) => tab.id === demoTab)?.path ?? '/diary';
  const iframeSrc = `${base}${activePath}?mode=demo&lang=${lang}&rev=${demoRev}`;
  const launchLocalHref = `${base}/diary?mode=local&lang=${lang}`;

  const openLocal = () => {
    persistLocalMode(true);
    window.location.assign(launchLocalHref);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50/70 via-white to-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <img src={`${base}/64.png`} alt="Nutrito" className="h-8 w-8 rounded-lg" />
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold tracking-tight text-primary">Nutrito</span>
              <a
                href="https://maxito.net"
                className="hidden text-xs text-slate-500 transition-colors hover:text-slate-900 sm:inline"
              >
                {t('sc.by')}
              </a>
            </div>
          </div>
          <nav className="flex items-center gap-2 sm:gap-3">
            <a href="#ways" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 md:inline">
              {t('sc.navWays')}
            </a>
            <a href="#protein" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 md:inline">
              {t('sc.navMeals')}
            </a>
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
              {(['de', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`rounded-full px-2.5 py-1 uppercase transition-colors ${
                    lang === l ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <Button size="sm" onClick={openLocal} className="rounded-full">
              {t('sc.navCta')} <ArrowRight className="h-4 w-4" />
            </Button>
          </nav>
        </div>
      </header>

      {/* Hero + Interactive Phone Simulator */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:pt-14">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Left: Pitch & CTAs */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-medium text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" />
              {t('sc.badge')}
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1]">
              {t('sc.h1Before')}<span className="text-primary">{t('sc.h1Highlight')}</span>{t('sc.h1After')}
            </h1>

            <p className="max-w-xl text-lg leading-relaxed text-slate-600">{t('sc.sub')}</p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button size="lg" onClick={openLocal} className="h-12 rounded-xl px-6 text-base shadow-sm">
                <HardDrive className="h-4 w-4" />
                {t('sc.ctaLocal')}
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" asChild className="h-12 rounded-xl bg-white px-6 text-base">
                <a href="#self-host">
                  <Cloud className="h-4 w-4" />
                  {t('sc.ctaSelfHost')}
                </a>
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 text-sm">
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">{t('sc.feat1Title')}</div>
                <div className="text-xs text-slate-500">{t('sc.feat1Sub')}</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">{t('sc.feat2Title')}</div>
                <div className="text-xs text-slate-500">{t('sc.feat2Sub')}</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">{t('sc.feat3Title')}</div>
                <div className="text-xs text-slate-500">{t('sc.feat3Sub')}</div>
              </div>
            </div>
          </div>

          {/* Right: Live Mobile Simulator */}
          <div className="flex flex-col items-center lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
              {DEMO_TABS.map(({ id, labelKey, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDemoTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    demoTab === id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t(labelKey)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDemoRev((r) => r + 1)}
                title={t('menu.resetDemo')}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" /> {t('sc.reset')}
              </button>
            </div>

            {/* iPhone-style device shell (390px inner width = standard iPhone) */}
            <div className="relative w-full max-w-[410px] rounded-[46px] border-[10px] border-slate-900 bg-slate-900 shadow-2xl shadow-emerald-950/15 ring-1 ring-slate-800">
              {/* Top status bar + Dynamic Island */}
              <div className="flex h-8 items-center justify-between rounded-t-[36px] bg-white px-6 pt-1 text-[11px] font-semibold text-slate-900 select-none">
                <span>9:41</span>
                <span className="h-4 w-24 rounded-full bg-slate-950" aria-hidden="true" />
                <span className="text-[10px] tracking-tight">5G · 100%</span>
              </div>

              {/* Live Nutrito App inside the simulator */}
              <div className="relative h-[640px] w-full overflow-hidden rounded-b-[36px] bg-white">
                <iframe
                  key={`${demoTab}-${lang}-${demoRev}`}
                  src={iframeSrc}
                  title="Nutrito live interactive demo"
                  className="h-full w-full border-0"
                />
              </div>
            </div>

            <p className="mt-3 flex items-center gap-1.5 text-center text-xs text-slate-500">
              <Smartphone className="h-3.5 w-3.5 text-primary" />
              {t('sc.phoneCaption')}
            </p>
          </div>
        </div>
      </section>

      {/* 2g/kg Interactive Calculator + Real Sample Day */}
      <section id="protein" className="border-y border-slate-200/70 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{t('sc.calcHeading')}</h2>
            <p className="mt-2 text-slate-600">
              {t('sc.calcSubBefore')}
              <strong className="text-slate-900">{t('sc.calcSubStrong1')}</strong>
              {t('sc.calcSubMid')}
              <strong className="text-slate-900">{t('sc.calcSubStrong2')}</strong>
              {t('sc.calcSubAfter')}
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Calculator */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 lg:col-span-5">
              <div className="flex items-center justify-between">
                <label htmlFor="bw-range" className="text-sm font-semibold text-emerald-950">
                  {t('sc.yourWeight')}
                </label>
                <span className="rounded-lg bg-white px-3 py-1 text-lg font-bold tabular-nums text-emerald-900 shadow-sm">
                  {weightKg} kg
                </span>
              </div>
              <input
                id="bw-range"
                type="range"
                min={45}
                max={120}
                step={1}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="mt-4 w-full accent-primary"
              />
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-slate-500">{t('sc.dailyProtein')}</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-primary">{proteinTarget} g</div>
                </div>
                <div className="rounded-xl bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-slate-500">{t('sc.suggestedFiber')}</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">≥ 30 g</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{t('sc.suggestedFiberHint')}</div>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-emerald-900/80">
                {t('sc.sampleSummary', {
                  protein: Math.round(sampleTotals.protein),
                  fiber: Math.round(sampleTotals.fiber),
                  kcal: Math.round(sampleTotals.calories),
                  cost: formatPrice(sampleTotals.cost, 'EUR'),
                })}
              </p>
            </div>

            {/* 3 Sample Meals from starter pack */}
            <div className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
              {sampleMeals.map((m) => {
                const n = m.totalNutrition;
                const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
                const pct = macroKcal > 0 ? Math.round(((n.protein * 4) / macroKcal) * 100) : 0;
                const gPerEur = m.totalCost.amount > 0 ? Math.round(n.protein / m.totalCost.amount) : 0;
                return (
                  <div key={m.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{m.name}</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.description}</p>
                    </div>
                    <div className="mt-4 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">{t('macro.protein')}</span>
                        <span className="font-semibold text-primary">{Math.round(n.protein)} g</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{t('sc.cardCalories')}</span>
                        <span className="whitespace-nowrap font-medium text-slate-800">
                          {Math.round(n.calories)} kcal · {Math.round(n.fiber)}g
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">{t('sc.cardDensity')}</span>
                        <span className="whitespace-nowrap font-medium text-slate-800">
                          {pct}% P · {gPerEur} g/€
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{t('sc.cardCost')}</span>
                        <span className="font-semibold text-slate-900">{formatPrice(m.totalCost.amount, m.totalCost.currency)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Ways to Run Nutrito */}
      <section id="ways" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{t('sc.waysHeading')}</h2>
          <p className="mt-2 text-slate-600">{t('sc.waysSub')}</p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Option 1: Local-first */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-primary/30 bg-white p-6 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <HardDrive className="h-3.5 w-3.5" /> {t('sc.opt1Badge')}
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-950">{t('sc.opt1Title')}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('sc.opt1Sub')}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {(['sc.opt1Li1', 'sc.opt1Li2', 'sc.opt1Li3', 'sc.opt1Li4'] as const).map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span>{t(k)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6">
              <Button className="h-11 w-full rounded-xl" onClick={openLocal}>
                {t('sc.opt1Btn')} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Option 2: Self-host on Cloudflare */}
          <div id="self-host" className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <Cloud className="h-3.5 w-3.5" /> {t('sc.opt2Badge')}
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-950">{t('sc.opt2Title')}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('sc.opt2Sub')}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {(['sc.opt2Li1', 'sc.opt2Li2', 'sc.opt2Li3', 'sc.opt2Li4'] as const).map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span>{t(k)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" className="h-11 flex-1 rounded-xl" asChild>
                <a href={DEPLOY_URL} target="_blank" rel="noreferrer">
                  {t('sc.opt2Btn')} <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
              <Button variant="ghost" className="h-11 rounded-xl" asChild>
                <a href={REPO_URL} target="_blank" rel="noreferrer">
                  <Github className="h-4 w-4" /> GitHub
                </a>
              </Button>
            </div>
          </div>
        </div>

        {/* Privacy strip */}
        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-900 p-6 text-slate-100 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <Shield className="mt-0.5 h-6 w-6 flex-shrink-0 text-emerald-400" />
            <div>
              <div className="font-semibold">{t('sc.privacyTitle')}</div>
              <p className="mt-0.5 text-sm text-slate-300">{t('sc.privacyText')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap text-xs text-slate-400">
            <Lock className="h-4 w-4 text-emerald-400" /> {t('sc.mit')}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/80 bg-white py-8 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl space-y-1 px-4">
          <p>
            {t('sc.footerCredit')}
            <a href="https://maxito.net" className="font-medium text-slate-700 hover:underline">
              maxito.net
            </a>
          </p>
          <p>
            {t('sc.footerOff')}
            <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="hover:underline">
              Open Food Facts
            </a>{' '}
            (ODbL 1.0).
          </p>
        </div>
      </footer>
    </div>
  );
}
