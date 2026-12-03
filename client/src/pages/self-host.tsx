import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import {
  ArrowLeft, Check, Copy, ExternalLink, FileText, Github, Globe, HeartHandshake, KeyRound, Mail, ShieldCheck,
  Sparkles, Wallet,
} from 'lucide-react';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import {
  CloudflareMark, CONTACT_EMAIL, DEPLOY_DOC_URL, DEPLOY_URL, REPO_URL, SHOWCASE_PATH, ShowcaseFooter, ShowcaseHeader,
} from './showcaseChrome';
import './showcase.css';

const CLI = [
  'git clone https://github.com/ElMaxito/nutrito.git && cd nutrito',
  'npm install',
  'npx wrangler login',
  'npx wrangler d1 create nutrito',
  'npm run build && npx wrangler deploy',
].join('\n');

const CALM: ReadonlyArray<{ title: TranslationKey; text: TranslationKey; icon: typeof Check }> = [
  { title: 'sh.calm1Title', text: 'sh.calm1Text', icon: Wallet },
  { title: 'sh.calm2Title', text: 'sh.calm2Text', icon: ShieldCheck },
  { title: 'sh.calm3Title', text: 'sh.calm3Text', icon: KeyRound },
  { title: 'sh.calm4Title', text: 'sh.calm4Text', icon: Sparkles },
];

const CRUMBS = ['Workers & Pages', 'nutrito', 'Domains'];

/** Renders **bold** spans from a dictionary string. */
function rich(text: string): ReactNode {
  return text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

export default function SelfHostPage() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  // Arriving from the landing page: start at the top.
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!copied) return undefined;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  const copyCli = async () => {
    try {
      await navigator.clipboard.writeText(CLI);
      setCopied(true);
    } catch {
      /* clipboard blocked: the commands stay selectable */
    }
  };

  const deployButton = (
    <a href={DEPLOY_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary sc-btn--cf">
      <CloudflareMark />
      {t('sc.opt2Btn')}
      <ExternalLink aria-hidden="true" />
    </a>
  );

  return (
    <div className="sc">
      <ShowcaseHeader
        brandHref={SHOWCASE_PATH}
        links={
          <Link href={SHOWCASE_PATH} className="sc-nav__link sc-nav__back">
            <ArrowLeft aria-hidden="true" />
            {t('sh.back')}
          </Link>
        }
      />

      <main>
        {/* Hero: the promise and the one button that does it */}
        <section className="sc-guide-hero">
          <div className="sc-container sc-guide-hero__grid">
            <div className="sc-hero__text">
              <h1 className="sc-h1">
                <span className="sc-h1__lead">{t('sh.h1Lead')}</span>
                <span className="sc-h1__tail">{t('sh.h1Tail')}</span>
              </h1>
              <p className="sc-lede">{t('sh.sub')}</p>
              <div className="sc-hero__actions">
                <a href="#steps" className="sc-btn sc-btn--primary">
                  {t('sh.ctaSteps')}
                </a>
                {deployButton}
              </div>
            </div>
            <div className="sc-guide-hero__mark" aria-hidden="true">
              <CloudflareMark />
            </div>
          </div>
        </section>

        {/* Reassurance */}
        <section className="sc-section sc-calm">
          <div className="sc-container">
            <div className="sc-head">
              <h2>{t('sh.calmHeading')}</h2>
              <p className="sc-head__lead">{t('sh.calmText')}</p>
            </div>
            <dl className="sc-calm__grid">
              {CALM.map(({ title, text, icon: Icon }) => (
                <div key={title} className="sc-calm__item">
                  <dt>
                    <Icon aria-hidden="true" />
                    {t(title)}
                  </dt>
                  <dd>{t(text)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* The four steps */}
        <section id="steps" className="sc-section sc-steps">
          <div className="sc-container">
            <div className="sc-head">
              <h2>{t('sh.stepsHeading')}</h2>
              <p className="sc-head__lead">{t('sh.stepsSub')}</p>
            </div>

            <ol className="sc-steps__list">
              <li className="sc-step">
                <span className="sc-step__num num" aria-hidden="true">1</span>
                <div className="sc-step__body">
                  <h3>{t('sh.step1Title')}</h3>
                  <p>{rich(t('sh.step1Text'))}</p>
                  <div className="sc-step__actions">
                    <a href="https://github.com/signup" target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary">
                      <Github aria-hidden="true" />
                      {t('sh.step1Github')}
                    </a>
                    <a href="https://dash.cloudflare.com/sign-up" target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary sc-btn--cf">
                      <CloudflareMark />
                      {t('sh.step1Cf')}
                    </a>
                  </div>
                </div>
              </li>

              <li className="sc-step">
                <span className="sc-step__num num" aria-hidden="true">2</span>
                <div className="sc-step__body">
                  <h3>{t('sh.step2Title')}</h3>
                  <p>{rich(t('sh.step2Text'))}</p>
                  <div className="sc-step__actions">{deployButton}</div>
                </div>
              </li>

              <li className="sc-step">
                <span className="sc-step__num num" aria-hidden="true">3</span>
                <div className="sc-step__body">
                  <h3>{t('sh.step3Title')}</h3>
                  <p>
                    {t('sh.step3Before')}{' '}
                    <span className="sc-crumbs">
                      {CRUMBS.map((c, i) => (
                        <span key={c} className="sc-crumbs__item">
                          {i > 0 ? <span className="sc-crumbs__sep" aria-hidden="true">/</span> : null}
                          <span className="sc-crumbs__label">{c}</span>
                        </span>
                      ))}
                    </span>{' '}
                    {rich(t('sh.step3After'))}
                  </p>
                  <p className="sc-step__hint">
                    <Globe aria-hidden="true" />
                    <span className="mono">nutrito.&lt;your-subdomain&gt;.workers.dev</span>
                  </p>
                </div>
              </li>

              <li className="sc-step">
                <span className="sc-step__num num" aria-hidden="true">4</span>
                <div className="sc-step__body">
                  <h3>{t('sh.step4Title')}</h3>
                  <p>{rich(t('sh.step4Text'))}</p>
                  <p className="sc-step__hint">
                    <HeartHandshake aria-hidden="true" />
                    <span>{rich(t('sh.step4Optional'))}</span>
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* Manual route */}
        <section className="sc-section sc-cli">
          <div className="sc-container sc-cli__grid">
            <div className="sc-cli__text">
              <h2>{t('sh.cliHeading')}</h2>
              <p className="sc-head__lead">{t('sh.cliText')}</p>
              <p className="sc-cli__note">{t('sh.cliNote')}</p>
              <div className="sc-step__actions">
                <a href={DEPLOY_DOC_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary">
                  <FileText aria-hidden="true" />
                  {t('sh.cliDoc')}
                </a>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--quiet">
                  <Github aria-hidden="true" />
                  GitHub
                </a>
              </div>
            </div>
            <div className="sc-code">
              <div className="sc-code__bar">
                <span className="sc-code__title">Terminal</span>
                <button type="button" className="sc-code__copy" onClick={copyCli} aria-live="polite">
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copied ? t('sh.copied') : t('sh.copy')}
                </button>
              </div>
              <pre className="sc-code__pre">
                <code>{CLI}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* Back to the landing page */}
        <section className="sc-privacy sc-guide-end">
          <div className="sc-container sc-guide-end__row">
            <div className="sc-guide-end__text">
              <h2>{t('sc.opt2Title')}</h2>
              <p className="sc-guide-end__help">
                <Mail aria-hidden="true" />
                <span>
                  {t('sh.helpBefore')}
                  <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                  {t('sh.helpAfter')}
                </span>
              </p>
            </div>
            <div className="sc-hero__actions">
              <a href={DEPLOY_URL} target="_blank" rel="noreferrer" className="sc-btn sc-btn--secondary sc-btn--cf">
                <CloudflareMark />
                {t('sc.opt2Btn')}
                <ExternalLink aria-hidden="true" />
              </a>
              <Link href={SHOWCASE_PATH} className="sc-btn sc-btn--quiet sc-btn--on-dark">
                <ArrowLeft aria-hidden="true" />
                {t('sh.back')}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <ShowcaseFooter />
    </div>
  );
}
