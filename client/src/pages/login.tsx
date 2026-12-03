import { useState } from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ApiError } from '@/lib/api';

const FIREBASE_ERRORS: Record<string, string> = {
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Please allow popups for this site.',
  'auth/network-request-failed': 'No connection. Please check your internet and try again.',
  'auth/unauthorized-domain':
    'This domain is not authorized in Firebase. Add it under Authentication → Settings → Authorized domains.',
};

/** Sign-in (Google for the Firebase fallback) or an explanation of what's missing. */
export default function AuthProblemPage({ error }: { error: ApiError | null }) {
  const [busy, setBusy] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const google = error?.code === 'firebase_signin';
  const setup = error?.code === 'auth_not_configured' || error?.code === 'no_db';

  const signInWithGoogle = async () => {
    setBusy(true);
    setSignInError(null);
    try {
      await (await import('@/lib/backend/firebase')).signIn();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      setSignInError(FIREBASE_ERRORS[code] ?? 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-br from-green-50 via-blue-50 to-green-100 px-6 text-center">
      <img src="/128.png" alt="" className="mb-6 h-20 w-20" />
      <h1 className="text-4xl font-bold tracking-tight text-primary">Nutrito</h1>
      <p className="mt-2 text-gray-600">Your personal nutrition assistant</p>
      <div className="mt-8 w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-left shadow-lg">
        {google ? (
          <>
            {signInError && (
              <div className="flex items-start gap-2 rounded-md bg-red-50 p-3 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {signInError}
              </div>
            )}
            <Button variant="outline" className="h-12 w-full text-base" onClick={signInWithGoogle} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
              Sign in with Google
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-start gap-2 text-sm text-gray-700">
              <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-500" />
              <div>
                <p className="font-medium">{setup ? 'This deployment is not set up yet' : 'You are not signed in'}</p>
                <p className="mt-1 text-muted-foreground">{error?.message ?? 'Could not reach the server.'}</p>
                {setup && (
                  <p className="mt-2 text-muted-foreground">
                    See <span className="font-mono">docs/DEPLOY.md</span> in the repository.
                  </p>
                )}
              </div>
            </div>
            <Button
              className="h-11 w-full"
              onClick={() => (setup || !error ? window.location.reload() : window.location.assign('/api/login'))}
            >
              <RefreshCw /> {setup || !error ? 'Try again' : 'Sign in'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.4a7.2 7.2 0 0 1 0-4.6V6.7h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.7l4 3.1C6.3 6.9 8.9 4.8 12 4.8z" />
    </svg>
  );
}
