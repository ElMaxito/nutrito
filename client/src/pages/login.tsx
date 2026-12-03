import { useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { post } from '@/lib/api';
import { inviteFromUrl, useAuth, type User } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';

function Shell({ children }: { children: ReactNode }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-br from-green-50 via-blue-50 to-green-100 px-6 py-8 text-center">
      <img src="/128.png" alt="" className="mb-6 h-20 w-20" />
      <h1 className="text-4xl font-bold tracking-tight text-primary">Nutrito</h1>
      <p className="mt-2 text-gray-600">{t('login.tagline')}</p>
      <div className="mt-8 w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-left shadow-lg">{children}</div>
      <button
        type="button"
        onClick={() => setLang(lang === 'de' ? 'en' : 'de')}
        className="mt-4 text-xs text-muted-foreground hover:text-foreground"
      >
        {lang === 'de' ? 'Switch to English' : 'Auf Deutsch wechseln'}
      </button>
    </div>
  );
}

function Notice({ title, children, action }: { title: string; children?: ReactNode; action: ReactNode }) {
  return (
    <>
      <div className="flex items-start gap-2 text-sm text-gray-700">
        <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-500" />
        <div>
          <p className="font-medium">{title}</p>
          <div className="mt-1 text-muted-foreground">{children}</div>
        </div>
      </div>
      {action}
    </>
  );
}

type Flow = 'setup' | 'register' | 'login';

function CredentialsForm({ flow, inviteCode }: { flow: Flow; inviteCode?: string }) {
  const { onAuthenticated } = useAuth();
  const { t } = useI18n();
  const copy = {
    setup: { title: t('login.setupTitle'), text: t('login.setupText'), button: t('login.setupBtn'), path: '/auth/setup' },
    register: { title: t('login.registerTitle'), text: t('login.registerText'), button: t('login.registerBtn'), path: '/auth/register' },
    login: { title: t('login.signInTitle'), text: '', button: t('login.signInBtn'), path: '/auth/login' },
  }[flow];
  const creating = flow !== 'login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (creating && password.length < 8) return setError(t('login.errShortPw'));
    if (creating && password !== confirm) return setError(t('login.errMismatchPw'));
    setBusy(true);
    setError('');
    try {
      onAuthenticated(await post<User>(copy.path, { email, password, inviteCode }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.errGeneric'));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">{copy.title}</h2>
        {copy.text && <p className="mt-1 text-sm text-muted-foreground">{copy.text}</p>}
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        {t('login.email')}
        <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        {t('login.password')}
        <Input
          type="password"
          autoComplete={creating ? 'new-password' : 'current-password'}
          required
          minLength={creating ? 8 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {creating && (
        <label className="block space-y-1.5 text-sm font-medium">
          {t('login.confirmPassword')}
          <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy ? t('common.pleaseWait') : copy.button}
      </Button>
    </form>
  );
}

/** Shown while nobody is signed in: sign in, first-run setup, invite sign-up, or what is missing. */
export default function LoginPage() {
  const { error, authStatus } = useAuth();
  const { t } = useI18n();
  const invite = inviteFromUrl();
  const [dismissedInvite, setDismissedInvite] = useState(false);
  const reload = <Button className="h-11 w-full" onClick={() => window.location.reload()}><RefreshCw /> {t('common.tryAgain')}</Button>;

  if (error?.code === 'no_db' || error?.code === 'no_api') {
    return (
      <Shell>
        <Notice title={t('login.notSetupTitle')} action={reload}>
          <p>{error.message}</p>
          <p className="mt-2 font-mono text-xs">{t('login.seeDocs')}</p>
        </Notice>
      </Shell>
    );
  }

  if (authStatus?.mode === 'builtin') {
    if (!authStatus.hasUsers) return <Shell><CredentialsForm flow="setup" /></Shell>;
    if (invite && !dismissedInvite) {
      return authStatus.inviteValid ? (
        <Shell><CredentialsForm flow="register" inviteCode={invite} /></Shell>
      ) : (
        <Shell>
          <Notice
            title={t('login.invalidInviteTitle')}
            action={<Button className="h-11 w-full" onClick={() => setDismissedInvite(true)}>{t('login.signInBtn')}</Button>}
          >
            {t('login.invalidInviteText')}
          </Notice>
        </Shell>
      );
    }
    return <Shell><CredentialsForm flow="login" /></Shell>;
  }

  if (authStatus?.mode === 'access') {
    return (
      <Shell>
        <Notice title={t('login.accessTitle')} action={<Button className="h-11 w-full" onClick={() => window.location.assign('/api/login')}>{t('login.signInBtn')}</Button>}>
          {t('login.accessText')}
        </Notice>
      </Shell>
    );
  }

  return (
    <Shell>
      <Notice
        title={t('login.notSignedIn')}
        action={
          <Button className="h-11 w-full" onClick={() => (error ? window.location.assign('/api/login') : window.location.reload())}>
            <RefreshCw /> {error ? t('login.signInBtn') : t('common.tryAgain')}
          </Button>
        }
      >
        {error?.message ?? t('login.unreachable')}
      </Notice>
    </Shell>
  );
}
