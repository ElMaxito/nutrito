import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'wouter';
import {
  ArrowRight, BarChart2, BookOpen, CalendarDays, Check, Cloud, ExternalLink, Github, HardDrive,
  Infinity as InfinityIcon, Lock, Package, RotateCcw, ShieldCheck, Smartphone, UtensilsCrossed, Wallet,
} from 'lucide-react';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import {
  CloudflareMark, DEPLOY_URL, REPO_URL, ShowcaseFooter, ShowcaseHeader, useBase, useOpenLocal,
} from './showcaseChrome';
import './showcase.css';

const DEMO_TABS: ReadonlyArray<{ id: 'diary' | 'meals' | 'stats' | 'food'; labelKey: TranslationKey; path: string; icon: typeof CalendarDays }> = [
  { id: 'diary', labelKey: 'nav.diary', path: '/diary', icon: CalendarDays },
  { id: 'meals', labelKey: 'nav.meals', path: '/meals', icon: UtensilsCrossed },
  { id: 'stats', labelKey: 'nav.progress', path: '/stats', icon: BarChart2 },
  { id: 'food', labelKey: 'nav.items', path: '/food', icon: Package },
];

const FACTS: ReadonlyArray<{ title: TranslationKey; sub: TranslationKey; icon: typeof Check }> = [
  { title: 'sc.feat1Title', sub: 'sc.feat1Sub', icon: InfinityIcon },
  { title: 'sc.feat2Title', sub: 'sc.feat2Sub', icon: Wallet },
  { title: 'sc.feat3Title', sub: 'sc.feat3Sub', icon: ShieldCheck },
];

/**
 * The Nutrito twin-leaf heart, drawn without the wordmark: a backdrop for the hero, never a logo.
 * Colours come from the stylesheet tokens (.sc-leaf__*).
 */
function LeafHeart() {
  return (
    <svg className="sc-hero__leaves" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sc-leaf-back" x1="0.15" y1="0.05" x2="0.75" y2="1">
          <stop offset="0" className="sc-leaf__stop-mid" />
          <stop offset="1" className="sc-leaf__stop-deep" />
        </linearGradient>
        <linearGradient id="sc-leaf-front" x1="0.2" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" className="sc-leaf__stop-light" />
          <stop offset="0.55" className="sc-leaf__stop-mid" />
          <stop offset="1" className="sc-leaf__stop-deep" />
        </linearGradient>
        <linearGradient id="sc-leaf-shade" x1="0.3" y1="0" x2="0.7" y2="1">
          <stop offset="0" className="sc-leaf__stop-deep" />
          <stop offset="1" className="sc-leaf__stop-dark" />
        </linearGradient>
      </defs>
      {/* back leaf: the rounded left lobe */}
      <path
        fill="url(#sc-leaf-back)"
        d="M248 470C140 410 18 310 22 190C26 95 95 58 150 70C196 80 226 102 238 132C262 214 268 370 248 470Z"
      />
      <g className="sc-leaf__veins">
        <path d="M248 466C205 380 150 250 128 82" />
        <path d="M222 412Q160 392 108 362M194 342Q130 322 70 292M170 272Q110 246 52 220M151 204Q102 172 58 142M137 140Q106 108 82 88" />
      </g>
      {/* front leaf: the long pointed right leaf, its right half in shade */}
      <path
        fill="url(#sc-leaf-front)"
        d="M258 474C205 410 178 300 212 205C250 110 350 58 458 34C492 125 498 262 440 345C390 418 318 455 258 474Z"
      />
      <path
        fill="url(#sc-leaf-shade)"
        className="sc-leaf__shade"
        d="M258 474C300 360 365 190 458 34C492 125 498 262 440 345C390 418 318 455 258 474Z"
      />
      <g className="sc-leaf__veins">
        <path d="M260 470C300 360 365 190 454 40" />
        <path d="M290 386Q255 346 216 322M318 316Q280 266 234 236M348 246Q310 192 272 162M380 176Q352 128 322 102M412 110Q396 82 382 64" />
        <path d="M300 360Q350 370 386 388M330 286Q390 290 444 310M360 216Q420 216 474 230M392 148Q440 145 482 150M425 86Q455 82 476 90" />
      </g>
    </svg>
  );
}

/** Feeds the page's scroll offset (px, capped) to --sc-scroll on the hero; the stylesheet turns it into a slow drift. */
function useHeroParallax(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window.matchMedia !== 'function') return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = -1;
    const write = () => {
      frame = 0;
      const y = Math.round(Math.min(Math.max(window.scrollY, 0), 1400));
      if (y !== last) {
        last = y;
        el.style.setProperty('--sc-scroll', String(y));
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    const attach = () => {
      if (reduce.matches) {
        window.removeEventListener('scroll', onScroll);
        el.style.removeProperty('--sc-scroll');
        last = -1;
      } else {
        window.addEventListener('scroll', onScroll, { passive: true });
        write();
      }
    };
    attach();
    reduce.addEventListener?.('change', attach);
    return () => {
      window.removeEventListener('scroll', onScroll);
      reduce.removeEventListener?.('change', attach);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}

type HeroScene = typeof import('./ShowcaseHeroScene').default;

/**
 * The animated hero (Three.js) as a separate chunk: fetched once the page has loaded and is idle,
 * never under prefers-reduced-motion. Until it is ready (or if it can't run) the SVG backdrop stays.
 */
function useHeroScene(): HeroScene | null {
  const [scene, setScene] = useState<HeroScene | null>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cancelled = false;
    let idle = 0;
    const load = () => {
      import('./ShowcaseHeroScene')
        .then((m) => {
          if (!cancelled && !reduce.matches) setScene(() => m.default);
        })
        .catch(() => {
          // offline or a stale deploy: the static backdrop is a fine fallback
        });
    };
    const schedule = () => {
      if (reduce.matches) {
        setScene(null);
        return;
      }
      const ric = window.requestIdleCallback;
      idle = ric ? ric(load, { timeout: 1200 }) : window.setTimeout(load, 300);
    };
    const onLoad = () => {
      schedule();
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', onLoad, { once: true });
    reduce.addEventListener?.('change', schedule);
    return () => {
      cancelled = true;
      window.removeEventListener('load', onLoad);
      reduce.removeEventListener?.('change', schedule);
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      window.clearTimeout(idle);
    };
  }, []);
  return scene;
}

export default function ShowcasePage() {
  const { lang, t } = useI18n();
  const base = useBase();
  const [demoTab, setDemoTab] = useState<(typeof DEMO_TABS)[number]['id']>('diary');
  const [demoRev, setDemoRev] = useState(0);

  const activePath = DEMO_TABS.find((tab) => tab.id === demoTab)?.path ?? '/diary';
  const iframeSrc = `${base}${activePath}?mode=demo&lang=${lang}&rev=${demoRev}`;
  const openLocal = useOpenLocal();
  const heroRef = useRef<HTMLElement>(null);
  useHeroParallax(heroRef);
  const Scene = useHeroScene();
  const [sceneReady, setSceneReady] = useState(false);
  useEffect(() => {
    if (!Scene) setSceneReady(false);
  }, [Scene]);

  // Coming back from the guide page: start at the top unless a section was linked.
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, []);

  return (
    <div className="sc">
      <ShowcaseHeader
        links={
          <>
            <a href="#ways" className="sc-nav__link sc-nav__anchor">
              {t('sc.navWays')}
            </a>
            <a href="#community" className="sc-nav__link sc-nav__anchor">
              {t('sc.navCommunity')}
            </a>
          </>
        }
      />

      <main>
        {/* Hero: the pitch beside the live app */}
        <section className={`sc-hero${sceneReady ? ' sc-hero--scene' : ''}`} ref={heroRef}>
          <div className="sc-hero__backdrop" aria-hidden="true">
            <div className="sc-hero__motif">
              <LeafHeart />
            </div>
          </div>
          {Scene && <Scene heroRef={heroRef} onReady={() => setSceneReady(true)} />}
          <div className="sc-container sc-hero__grid">
            <div className="sc-hero__text">
              <h1 className="sc-h1">
                <span className="sc-h1__lead">{t('sc.h1Lead')}</span>
                <span className="sc-h1__tail">{t('sc.h1Tail')}</span>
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

        {/* Community meals: the photograph beside the promise */}
        <section id="community" className="sc-section sc-community">
          <div className="sc-container sc-community__grid">
            <figure className="sc-community__figure">
              <img
                src={`${base}/community-cooking.jpg`}
                alt={t('sc.communityAlt')}
                width={1200}
                height={896}
                loading="lazy"
                decoding="async"
              />
            </figure>
            <div className="sc-community__text">
              <p className="sc-tag">{t('sc.communityStatus')}</p>
              <h2>{t('sc.communityHeading')}</h2>
              <p className="sc-community__lead">{t('sc.communityText')}</p>
              <p className="sc-community__note">
                <UtensilsCrossed aria-hidden="true" />
                <span>{t('sc.communityNote')}</span>
              </p>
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
                    <CloudflareMark className="sc-path__cf" />
                    {t('sc.opt2Title')}
                  </h3>
                  <p className="sc-path__note">{t('sc.opt2Badge')}</p>
                </div>
                <p className="sc-path__sub">{t('sc.opt2Sub')}</p>
                <Link href="/self-host" className="sc-guide-link">
                  <BookOpen aria-hidden="true" />
                  <span>{t('sc.opt2Guide')}</span>
                </Link>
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

      <ShowcaseFooter />
    </div>
  );
}
