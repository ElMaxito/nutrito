import type { ReactNode } from 'react';
import { ArrowRight, Github } from 'lucide-react';
import { Link } from 'wouter';
import { useI18n } from '@/lib/i18n';
import { persistLocalMode } from '@/lib/runtimeMode';

// Shared chrome for the public pages (landing page and self-hosting guide).

export const REPO_URL = 'https://github.com/ElMaxito/nutrito';
export const DEPLOY_URL = `https://deploy.workers.cloudflare.com/?url=${encodeURIComponent(REPO_URL)}`;
export const DEPLOY_DOC_URL = `${REPO_URL}/blob/main/docs/DEPLOY.md`;
export const CONTACT_EMAIL = 'nutrito@maxito.net';

/** The landing page's in-app path: / on maxito.net/nutrito, /showcase everywhere else. */
export const SHOWCASE_PATH = import.meta.env.VITE_SHOWCASE_LANDING === 'true' ? '/' : '/showcase';

export function useBase() {
  return (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
}

/** Switches the app to on-device mode and opens the diary. */
export function useOpenLocal() {
  const { lang } = useI18n();
  const base = useBase();
  return () => {
    persistLocalMode(true);
    window.location.assign(`${base}/diary?mode=local&lang=${lang}`);
  };
}

/** Cloudflare's two-tone cloud mark (shape from Simple Icons, CC0). Colours come from the stylesheet tokens. */
export function CloudflareMark({ className }: { className?: string }) {
  return (
    <svg className={`sc-cf ${className ?? ''}`} viewBox="0 7 24 11" aria-hidden="true" focusable="false">
      <path
        className="sc-cf__main"
        d="M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268z"
      />
      <path
        className="sc-cf__side"
        d="M19.2656 11.2813c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727z"
      />
    </svg>
  );
}

/** Sticky top bar: wordmark left; page links, GitHub, language switch and the one action right. */
export function ShowcaseHeader({ links, brandHref }: { links?: ReactNode; brandHref?: string }) {
  const { lang, setLang, t } = useI18n();
  const base = useBase();
  const openLocal = useOpenLocal();

  const brand = (
    <>
      <img src={`${base}/64.png`} alt="Nutrito" width={34} height={34} />
      <span className="sc-brand__name">Nutrito</span>
    </>
  );

  return (
    <header className="sc-nav">
      <div className="sc-container sc-nav__bar">
        <div className="sc-brand">
          {brandHref ? (
            <Link href={brandHref} className="sc-brand__home">
              {brand}
            </Link>
          ) : (
            brand
          )}
          <a href="https://maxito.net" className="sc-brand__by">
            {t('sc.by')}
          </a>
        </div>
        <nav className="sc-nav__right" aria-label="Nutrito">
          {links}
          {links ? <span className="sc-nav__sep" aria-hidden="true" /> : null}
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
  );
}

export function ShowcaseFooter() {
  const { t } = useI18n();
  const base = useBase();
  return (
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
          <p>
            {t('sc.contact')}
            <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
