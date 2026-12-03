import { useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { post } from '@/lib/api';
import { inviteFromUrl, useAuth, type User } from '@/lib/auth';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-br from-green-50 via-blue-50 to-green-100 px-6 py-8 text-center">
      <img src="/128.png" alt="" className="mb-6 h-20 w-20" />
      <h1 className="text-4xl font-bold tracking-tight text-primary">Nutrito</h1>
      <p className="mt-2 text-gray-600">Your personal nutrition assistant</p>
      <div className="mt-8 w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-left shadow-lg">{children}</div>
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

const COPY: Record<Flow, { title: string; text: string; button: string; path: string }> = {
  setup: {
    title: 'Welcome to Nutrito – create your account',
    text: 'You are the first one here, so this account becomes the owner. Sign-ups are closed afterwards; you can invite a partner or family member later from the account menu.',
    button: 'Create account',
    path: '/auth/setup',
  },
  register: {
    title: 'Join this Nutrito household',
    text: 'You were invited. Choose an email and password for your own account – your diary stays private, shared foods are visible to everyone here.',
    button: 'Join',
    path: '/auth/register',
  },
  login: { title: 'Sign in', text: '', button: 'Sign in', path: '/auth/login' },
};

function CredentialsForm({ flow, inviteCode }: { flow: Flow; inviteCode?: string }) {
  const { onAuthenticated } = useAuth();
  const copy = COPY[flow];
  const creating = flow !== 'login';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (creating && password.length < 8) return setError('Use at least 8 characters for your password.');
    if (creating && password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      onAuthenticated(await post<User>(copy.path, { email, password, inviteCode }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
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
        Email
        <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="block space-y-1.5 text-sm font-medium">
        Password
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
          Confirm password
          <Input type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy ? 'Please wait…' : copy.button}
      </Button>
    </form>
  );
}

/** Shown while nobody is signed in: sign in, first-run setup, invite sign-up, or what is missing. */
export default function LoginPage() {
  const { error, authStatus } = useAuth();
  const invite = inviteFromUrl();
  const [dismissedInvite, setDismissedInvite] = useState(false);
  const reload = <Button className="h-11 w-full" onClick={() => window.location.reload()}><RefreshCw /> Try again</Button>;

  if (error?.code === 'no_db' || error?.code === 'no_api') {
    return (
      <Shell>
        <Notice title="This deployment is not set up yet" action={reload}>
          <p>{error.message}</p>
          <p className="mt-2">
            See <span className="font-mono">docs/DEPLOY.md</span> in the repository.
          </p>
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
            title="This invite link is invalid or expired"
            action={<Button className="h-11 w-full" onClick={() => setDismissedInvite(true)}>Sign in</Button>}
          >
            Invite links work once and for seven days. Ask for a new one, or sign in if you already have an account.
          </Notice>
        </Shell>
      );
    }
    return <Shell><CredentialsForm flow="login" /></Shell>;
  }

  if (authStatus?.mode === 'access') {
    return (
      <Shell>
        <Notice title="Sign in with Cloudflare Access" action={<Button className="h-11 w-full" onClick={() => window.location.assign('/api/login')}>Sign in</Button>}>
          This Nutrito is protected by Cloudflare Access.
        </Notice>
      </Shell>
    );
  }

  return (
    <Shell>
      <Notice
        title="You are not signed in"
        action={
          <Button className="h-11 w-full" onClick={() => (error ? window.location.assign('/api/login') : window.location.reload())}>
            <RefreshCw /> {error ? 'Sign in' : 'Try again'}
          </Button>
        }
      >
        {error?.message ?? 'Could not reach the server.'}
      </Notice>
    </Shell>
  );
}
