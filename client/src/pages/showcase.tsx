import { useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRight, BarChart2, CalendarDays, Check, Cloud, ExternalLink, Github, HardDrive,
  Infinity as InfinityIcon, Lock, Package, RotateCcw, ShieldCheck, Smartphone, UtensilsCrossed, Wallet,
} from 'lucide-react';
import { formatPrice } from '@/lib/currency';
import { createVeganStarterPack } from '@/lib/demoSeed';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { persistLocalMode } from '@/lib/runtimeMode';
import './showcase.css';

const REPO_URL = 'https://github.com/ElMaxito/nutrito';
const DEPLOY_URL = `https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(REPO_URL)}`;

const DEMO_TABS: ReadonlyArray<{ id: 'diary' | 'meals' | 'stats' | 'food'; labelKey: TranslationKey; path: string; icon: typeof CalendarDays }> = [
  { id: 'diary', labelKey: 'nav.diary', path: '/diary', icon: CalendarDays },
  { id: 'meals', labelKey: 'nav.meals', path: '/meals', icon: UtensilsCrossed },
  { id: 'stats', labelKey: 'nav.progress', path: '/stats', icon: BarChart2 },
  { id: 'food', labelKey: 'nav.items', path: '/food', icon: Package },
];

const WEIGHT_MIN = 45;
const WEIGHT_MAX = 120;

const FACTS: ReadonlyArray<{ title: TranslationKey; sub: TranslationKey; icon: typeof Check }> = [
  { title: 'sc.feat1Title', sub: 'sc.feat1Sub', icon: InfinityIcon },
  { title: 'sc.feat2Title', sub: 'sc.feat2Sub', icon: Wallet },
  { title: 'sc.feat3Title', sub: 'sc.feat3Sub', icon: ShieldCheck },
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
  const coverPct = proteinTarget > 0 ? Math.round((sampleTotals.protein / proteinTarget) * 100) : 0;

  const activePath = DEMO_TABS.find((tab) => tab.id === demoTab)?.path ?? '/diary';
  const iframeSrc = `${base}${activePath}?mode=demo&lang=${lang}&rev=${demoRev}`;
  const launchLocalHref = `${base}/diary?mode=local&lang=${lang}`;

  const openLocal = () => {
    persistLocalMode(true);
    window.location.assign(launchLocalHref);
  };

  // The headline is one sentence in the dictionary; it is set as a lead line and a smaller second line.
  const h1After = t('sc.h1After');
  const h1Lead = `${t('sc.h1Before')}${t('sc.h1Highlight')}${h1After.trimStart().startsWith(',') ? ',' : ''}`;
  const h1Tail = h1After.replace(/^[\s,]+/, '');

  const rangeStyle = { '--pct': `${((weightKg - WEIGHT_MIN) / (WEIGHT_MAX - WEIGHT_MIN)) * 100}%` } as CSSProperties;
  const meterStyle = { '--fill': Math.min(coverPct, 100) / 100 } as CSSProperties;

  return (
    <div className="sc">
      {/* Top bar */}
      <header className="sc-nav">
        <div className="sc-container sc-nav__bar">
          <div className="sc-brand">
            <img src={`${base}/64.png`} alt="Nutrito" width={34} height={34} />
            <span className="sc-brand__name">Nutrito</span>
            <a href="https://maxito.net" className="sc-brand__by">
              {t('sc.by')}
            </a>
          </div>
          <nav className="sc-nav__right" aria-label="Nutrito">
            <a href="#ways" className="sc-nav__link sc-nav__anchor">
              {t('sc.navWays')}
            </a>
            <a href="#protein" className="sc-nav__link sc-nav__anchor">
              {t('sc.navMeals')}
            </a>
            <span className="sc-nav__sep" aria-hidden="true" />
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="sc-nav__link sc-nav__gh"
              aria-label={t('sc.githubLabel')}
              title={t('sc.githubLabel')}
            >
              <Github aria-hidden="true" />
              <span className="sc-nav__gh-text">GitHub</span>
            </a>
            <div className="sc-seg" role="group" aria-label="Language / Sprache">
              {(['de', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  lang={l}
                  onClick={() => setLang(l)}
                  aria-pressed={lang === l}
                  aria-label={l === 'de' ? 'Deutsch' : 'English'}
                >
                  {l === 'de' ? 'DE' : 'EN'}
                </button>
              ))}
            </div>
            <button type="button" onClick={openLocal} className="sc-btn sc-btn--primary sc-btn--sm sc-nav__cta">
              {t('sc.navCta')}
              <ArrowRight aria-hidden="true" />
            </button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero: the pitch beside the live app */}
        <section className="sc-hero">
          <div className="sc-container sc-hero__grid">
            <div className="sc-hero__text">
              <h1 className="sc-h1">
                <span className="sc-h1__lead">{h1Lead}</span>
                <span className="sc-h1__tail">{h1Tail}</span>
              </h1>
              <p className="sc-lede">{t('sc.sub')}</p>
              <div className="sc-hero__actions">
                <button type="button" onClick={openLocal} className="sc-btn sc-btn--primary">
                  <HardDrive aria-hidden="true" />
                  {t('sc.ctaLocal')}
                </button>
                <a href="#self-host" className="sc-btn sc-btn--secondary">
                  <Cloud aria-hidden="true" />
                  {t('sc.ctaSelfHost')}
                </a>
              </div>
            </div>

            <div className="sc-stage">
              <div className="sc-stage__controls">
                <div className="sc-seg sc-seg--tabs sc-stage__tabs" role="group" aria-label="Demo">
                  {DEMO_TABS.map(({ id, labelKey, icon: Icon }) => (
                    <button key={id} type="button" onClick={() => setDemoTab(id)} aria-pressed={demoTab === id}>
                      <Icon aria-hidden="true" />
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setDemoRev((r) => r + 1)}
                  title={t('menu.resetDemo')}
                  aria-label={t('menu.resetDemo')}
                  className="sc-reset"
                >
                  <RotateCcw aria-hidden="true" />
                  <span className="sc-vh">{t('sc.reset')}</span>
                </button>
              </div>

              {/* One device frame, the real app running inside it */}
              <div className="sc-device">
                <div className="sc-device__screen">
                  <div className="sc-device__bar" aria-hidden="true">
                    <span className="sc-device__island" />
                  </div>
                  <div className="sc-device__viewport">
                    <iframe
                      key={`${demoTab}-${lang}-${demoRev}`}
                      src={iframeSrc}
                      title="Nutrito live interactive demo"
                    />
                  </div>
                </div>
              </div>

              <p className="sc-caption">
                <Smartphone aria-hidden="true" />
                {t('sc.phoneCaption')}
              </p>
            </div>
          </div>
        </section>

        {/* Three facts, one rail */}
        <div className="sc-facts">
          <div className="sc-container">
            <dl>
              {FACTS.map(({ title, sub, icon: Icon }) => (
                <div key={title} className="sc-fact">
                  <dt>
                    <Icon aria-hidden="true" />
                    {t(title)}
                  </dt>
                  <dd>{t(sub)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* 2 g/kg gauge beside the sample-day ledger */}
        <section id="protein" className="sc-section">
          <div className="sc-container">
            <div className="sc-head">
              <h2>{t('sc.calcHeading')}</h2>
              <p className="sc-head__lead">
                {t('sc.calcSubBefore')}
                <strong>{t('sc.calcSubStrong1')}</strong>
                {t('sc.calcSubMid')}
                <strong>{t('sc.calcSubStrong2')}</strong>
                {t('sc.calcSubAfter')}
              </p>
            </div>

            <div className="sc-calc">
              <div className="sc-gauge">
                <div className="sc-gauge__top">
                  <label htmlFor="bw-range" className="sc-gauge__label">
                    {t('sc.yourWeight')}
                  </label>
                  <output htmlFor="bw-range" className="sc-gauge__readout num">
                    {weightKg}
                    <span className="sc-gauge__unit">kg</span>
                  </output>
                </div>
                <input
                  id="bw-range"
                  type="range"
                  min={WEIGHT_MIN}
                  max={WEIGHT_MAX}
                  step={1}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="sc-range"
                  style={rangeStyle}
                />
                <div className="sc-targets">
                  <div className="sc-target">
                    <div className="sc-target__label">{t('sc.dailyProtein')}</div>
                    <span className="sc-target__value sc-target__value--accent num">{proteinTarget}&nbsp;g</span>
                  </div>
                  <div className="sc-target">
                    <div className="sc-target__label">{t('sc.suggestedFiber')}</div>
                    <span className="sc-target__value num">≥&nbsp;30&nbsp;g</span>
                    <div className="sc-target__hint">{t('sc.suggestedFiberHint')}</div>
                  </div>
                </div>
                <div className="sc-meter">
                  <div className="sc-meter__label">
                    <span>{t('sc.mealsCover', { pct: coverPct })}</span>
                    <span className="num mono">
                      {Math.round(sampleTotals.protein)}&nbsp;/&nbsp;{proteinTarget}&nbsp;g
                    </span>
                  </div>
                  <div className="sc-meter__track" aria-hidden="true">
                    <div className="sc-meter__fill" style={meterStyle} />
                  </div>
                </div>
              </div>

              <div className="sc-ledger">
                <div className="sc-ledger__head" aria-hidden="true">
                  <span />
                  <div className="sc-ledger__cols">
                    <span>{t('macro.protein')}</span>
                    <span>{t('sc.cardCalories')}</span>
                    <span>{t('macro.fiber')}</span>
                    <span>{t('sc.cardCost')}</span>
                  </div>
                </div>
                <ul className="sc-meals">
                  {sampleMeals.map((m) => {
                    const n = m.totalNutrition;
                    const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9;
                    const pct = macroKcal > 0 ? Math.round(((n.protein * 4) / macroKcal) * 100) : 0;
                    const gPerEur = m.totalCost.amount > 0 ? Math.round(n.protein / m.totalCost.amount) : 0;
                    return (
                      <li key={m.id} className="sc-meal">
                        <div>
                          <h3 className="sc-meal__name">{m.name}</h3>
                          <p className="sc-meal__desc">{m.description}</p>
                        </div>
                        <div className="sc-meal__stats">
                          <div className="sc-stat">
                            <span className="sc-stat__label">{t('macro.protein')}</span>
                            <span className="sc-stat__value sc-stat__value--accent num mono">{Math.round(n.protein)}&nbsp;g</span>
                            <span className="sc-stat__sub num mono">{pct}%&nbsp;P</span>
                          </div>
                          <div className="sc-stat">
                            <span className="sc-stat__label">{t('sc.cardCalories')}</span>
                            <span className="sc-stat__value num mono">{Math.round(n.calories)}</span>
                            <span className="sc-stat__sub">kcal</span>
                          </div>
                          <div className="sc-stat">
                            <span className="sc-stat__label">{t('macro.fiber')}</span>
                            <span className="sc-stat__value num mono">{Math.round(n.fiber)}&nbsp;g</span>
                          </div>
                          <div className="sc-stat">
                            <span className="sc-stat__label">{t('sc.cardCost')}</span>
                            <span className="sc-stat__value num mono">{formatPrice(m.totalCost.amount, m.totalCost.currency)}</span>
                            <span className="sc-stat__sub num mono">{gPerEur}&nbsp;g/€</span>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <p className="sc-ledger__total">
                  {t('sc.sampleSummary', {
                    protein: Math.round(sampleTotals.protein),
                    fiber: Math.round(sampleTotals.fiber),
                    kcal: Math.round(sampleTotals.calories),
                    cost: formatPrice(sampleTotals.cost, 'EUR'),
                  })}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Two ways to run Nutrito */}
        <section id="ways" className="sc-section sc-ways">
          <div className="sc-container">
            <div className="sc-head">
              <h2>{t('sc.waysHeading')}</h2>
              <p className="sc-head__lead">{t('sc.waysSub')}</p>
            </div>

            <div className="sc-paths">
              <article className="sc-path sc-path--local">
                <div>
                  <h3 className="sc-path__title">
                    <HardDrive aria-hidden="true" />
                    {t('sc.opt1Title')}
                  </h3>
                  <p className="sc-path__note">{t('sc.opt1Badge')}</p>
                </div>
                <p className="sc-path__sub">{t('sc.opt1Sub')}</p>
                <ul className="sc-checks">
                  {(['sc.opt1Li1', 'sc.opt1Li2', 'sc.opt1Li3', 'sc.opt1Li4'] as const).map((k) => (
                    <li key={k}>
                      <Check aria-hidden="true" />
                      <span>{t(k)}</span>
                    </li>
                  ))}
                </ul>
                <div className="sc-path__actions">
                  <button type="button" className="sc-btn sc-btn--primary sc-btn--block" onClick={openLocal}>
                    {t('sc.opt1Btn')}
                    <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </article>

              <article id="self-host" className="sc-path sc-path--cloud">
                <div>
                  <h3 className="sc-path__title">
                    <Cloud aria-hidden="true" />
                    {t('sc.opt2Title')}
                  </h3>
                  <p className="sc-path__note">{t('sc.opt2Badge')}</p>
                </div>
                <p className="sc-path__sub">{t('sc.opt2Sub')}</p>
                <ul className="sc-checks">
                  {(['sc.opt2Li1', 'sc.opt2Li2', 'sc.opt2Li3', 'sc.opt2Li4'] as const).map((k) => (
                    <li key={k}>
                      <Check aria-hidden="true" />
                      <span>{t(k)}</span>
                    </li>
                  ))}
                </ul>
                <div className="sc-path__actions">
                  <a href={DEPLOY_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary sc-btn--grow">
                    {t('sc.opt2Btn')}
                    <ExternalLink aria-hidden="true" />
                  </a>
                  <a href={REPO_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--quiet">
                    <Github aria-hidden="true" />
                    GitHub
                  </a>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Privacy statement band */}
        <section className="sc-privacy">
          <div className="sc-container sc-privacy__grid">
            <div>
              <ShieldCheck className="sc-privacy__icon" aria-hidden="true" />
              <h2>{t('sc.privacyTitle')}</h2>
            </div>
            <div>
              <p className="sc-privacy__text">{t('sc.privacyText')}</p>
              <p className="sc-privacy__mit">
                <Lock aria-hidden="true" />
                {t('sc.mit')}
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="sc-footer">
        <div className="sc-container sc-footer__grid">
          <div className="sc-footer__mark">
            <img src={`${base}/64.png`} alt="" width={44} height={44} />
            <span>Nutrito</span>
          </div>
          <div className="sc-footer__lines">
            <p>
              {t('sc.footerCredit')}
              <a href="https://maxito.net">maxito.net</a>
            </p>
            <p>
              {t('sc.footerOff')}
              <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">
                Open Food Facts
              </a>{' '}
              (ODbL 1.0).
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
