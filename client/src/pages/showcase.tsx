import { useMemo, useState } from 'react';
import {
  ArrowRight, BarChart2, CalendarDays, Check, Cloud, ExternalLink, Github, HardDrive,
  Lock, Package, RotateCcw, Shield, Smartphone, Sparkles, UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createVeganStarterPack } from '@/lib/demoSeed';
import { persistLocalMode } from '@/lib/runtimeMode';

const REPO_URL = 'https://github.com/ElMaxito/nutrito';
const DEPLOY_URL = `https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(REPO_URL)}`;

const DEMO_TABS = [
  { id: 'diary', label: 'Diary', path: '/diary', icon: CalendarDays },
  { id: 'meals', label: 'Meals', path: '/meals', icon: UtensilsCrossed },
  { id: 'stats', label: 'Progress', path: '/stats', icon: BarChart2 },
  { id: 'food', label: 'Items', path: '/food', icon: Package },
] as const;

export default function ShowcasePage() {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const [demoTab, setDemoTab] = useState<(typeof DEMO_TABS)[number]['id']>('diary');
  const [demoRev, setDemoRev] = useState(0);
  const [weightKg, setWeightKg] = useState(75);

  const starterMeals = useMemo(() => createVeganStarterPack().meals, []);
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

  const activePath = DEMO_TABS.find((t) => t.id === demoTab)?.path ?? '/diary';
  const iframeSrc = `${base}${activePath}?mode=demo&rev=${demoRev}`;
  const launchLocalHref = `${base}/diary?mode=local`;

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
                by maxito.net
              </a>
            </div>
          </div>
          <nav className="flex items-center gap-2 sm:gap-3">
            <a href="#ways" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 md:inline">
              How to run it
            </a>
            <a href="#protein" className="hidden text-sm font-medium text-slate-600 hover:text-slate-900 md:inline">
              2g/kg plant meals
            </a>
            <Button size="sm" onClick={openLocal} className="rounded-full">
              Use free locally <ArrowRight className="h-4 w-4" />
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
              Open source (MIT) · Zero ads · Free forever
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl sm:leading-[1.1]">
              Hit <span className="text-primary">2g/kg</span> of healthy plant protein — and know what it costs.
            </h1>

            <p className="max-w-xl text-lg leading-relaxed text-slate-600">
              Nutrito is a fast, mobile-first food diary for calories, macros, fiber, and grocery cost. Start right now
              in your browser with zero account, or deploy your own private cloud instance for free on Cloudflare to
              sync across devices and share recipes with your partner.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button size="lg" onClick={openLocal} className="h-12 rounded-xl px-6 text-base shadow-sm">
                <HardDrive className="h-4 w-4" />
                Start free on this device
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button size="lg" variant="outline" asChild className="h-12 rounded-xl bg-white px-6 text-base">
                <a href="#self-host">
                  <Cloud className="h-4 w-4" />
                  Self-host for free
                </a>
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 text-sm">
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">0s to start</div>
                <div className="text-xs text-slate-500">Local IndexedDB, works offline</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">Cost per meal</div>
                <div className="text-xs text-slate-500">Track €/day &amp; g protein / €</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-white/90 p-3">
                <div className="font-semibold text-slate-900">100% yours</div>
                <div className="text-xs text-slate-500">JSON backup, no tracking</div>
              </div>
            </div>
          </div>

          {/* Right: Live Mobile Simulator */}
          <div className="flex flex-col items-center lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
              {DEMO_TABS.map(({ id, label, icon: Icon }) => (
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
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDemoRev((r) => r + 1)}
                title="Reset interactive demo"
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800"
              >
                <RotateCcw className="h-3 w-3" /> Reset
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
                  key={`${demoTab}-${demoRev}`}
                  src={iframeSrc}
                  title="Nutrito live interactive demo"
                  className="h-full w-full border-0"
                />
              </div>
            </div>

            <p className="mt-3 flex items-center gap-1.5 text-center text-xs text-slate-500">
              <Smartphone className="h-3.5 w-3.5 text-primary" />
              Live interactive app — tap any food, edit grams, switch tabs, or swipe days.
            </p>
          </div>
        </div>
      </section>

      {/* 2g/kg Interactive Calculator + Real Sample Day */}
      <section id="protein" className="border-y border-slate-200/70 bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              Built for hitting high plant protein without guesswork
            </h2>
            <p className="mt-2 text-slate-600">
              Getting ~2g of protein per kg of body weight on healthy whole foods takes two numbers most trackers hide:{' '}
              <strong className="text-slate-900">protein density (g / 100 kcal)</strong> and{' '}
              <strong className="text-slate-900">protein per euro</strong>. Nutrito shows both right next to your macros.
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Calculator */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 lg:col-span-5">
              <div className="flex items-center justify-between">
                <label htmlFor="bw-range" className="text-sm font-semibold text-emerald-950">
                  Your body weight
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
                  <div className="text-xs text-slate-500">Daily protein (2g/kg)</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-primary">{proteinTarget} g</div>
                </div>
                <div className="rounded-xl bg-white p-3.5 shadow-sm">
                  <div className="text-xs text-slate-500">Suggested fiber</div>
                  <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
                    {Math.max(35, Math.round(weightKg * 0.55))} g
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-emerald-900/80">
                The 3 example meals on the right already deliver{' '}
                <strong>{Math.round(sampleTotals.protein)} g protein</strong> and{' '}
                <strong>{Math.round(sampleTotals.fiber)} g fiber</strong> in{' '}
                <strong>{Math.round(sampleTotals.calories)} kcal</strong> for roughly{' '}
                <strong>€{sampleTotals.cost.toFixed(2)}/day</strong> — all 100% plant-based.
              </p>
            </div>

            {/* 3 Sample Meals from starter pack */}
            <div className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
              {sampleMeals.map((m) => {
                const n = m.totalNutrition;
                const density = n.calories > 0 ? (n.protein / n.calories) * 100 : 0;
                const gPerEur = m.totalCost.amount > 0 ? n.protein / m.totalCost.amount : 0;
                return (
                  <div key={m.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{m.name}</div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{m.description}</p>
                    </div>
                    <div className="mt-4 space-y-1.5 border-t border-slate-200/80 pt-3 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Protein</span>
                        <span className="font-semibold text-primary">{Math.round(n.protein)} g</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Calories</span>
                        <span className="font-medium text-slate-800 whitespace-nowrap">
                          {Math.round(n.calories)} kcal · {Math.round(n.fiber)}g fiber
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Density</span>
                        <span className="font-medium text-slate-800 whitespace-nowrap">
                          {density.toFixed(1)} g/100kcal · {Math.round(gPerEur)} g/€
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Est. cost</span>
                        <span className="font-semibold text-slate-900">€{m.totalCost.amount.toFixed(2)}</span>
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
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
            Pick how you want to use it
          </h2>
          <p className="mt-2 text-slate-600">
            Start locally with zero setup. If you later want cloud sync, household sharing, or API access for AI
            agents, export your JSON backup and import it into your own free Cloudflare instance in seconds.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {/* Option 1: Local-first */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-primary/30 bg-white p-6 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <HardDrive className="h-3.5 w-3.5" /> Fastest — no account
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-950">Use free on this device</h3>
              <p className="mt-2 text-sm text-slate-600">
                Everything stays in your browser&apos;s IndexedDB storage. Add it to your phone&apos;s Home Screen and
                start logging immediately.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {[
                  'Zero login, zero server, zero cost',
                  'Barcode scanner + Open Food Facts lookup',
                  '1-tap vegan 2g/kg starter foods & meals',
                  'Full JSON export & backup import anytime',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6">
              <Button className="h-11 w-full rounded-xl" onClick={openLocal}>
                Launch Nutrito locally <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Option 2: Self-host on Cloudflare */}
          <div id="self-host" className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <Cloud className="h-3.5 w-3.5" /> Sync + Household + API
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-950">Self-host on Cloudflare ($0/mo)</h3>
              <p className="mt-2 text-sm text-slate-600">
                One Worker + one D1 SQLite database in your own Cloudflare account. Built-in sign-in (or Cloudflare
                Access) with zero environment variables required.
              </p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {[
                  'Sync seamlessly across phone, tablet, and desktop',
                  'Invite your partner — private diaries, shared foods & meals',
                  'Personal API Bearer tokens for scripts & AI agents',
                  'Runs entirely on Cloudflare Free Tier',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" className="h-11 flex-1 rounded-xl" asChild>
                <a href={DEPLOY_URL} target="_blank" rel="noreferrer">
                  Deploy to Cloudflare <ExternalLink className="h-4 w-4" />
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
              <div className="font-semibold">Health data belongs to you — not an ad network.</div>
              <p className="mt-0.5 text-sm text-slate-300">
                No analytics, no cookies to third parties, no paywalled barcode scanner. The only external request
                Nutrito ever makes is looking up a barcode on Open Food Facts when you scan one.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
            <Lock className="h-4 w-4 text-emerald-400" /> MIT Licensed
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/80 bg-white py-8 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-6xl space-y-1 px-4">
          <p>
            Nutrito · Open source under MIT · Made by{' '}
            <a href="https://maxito.net" className="font-medium text-slate-700 hover:underline">
              maxito.net
            </a>
          </p>
          <p>
            Product lookups powered by{' '}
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
