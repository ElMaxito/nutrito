import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ApiError } from '@/lib/api';

/** Explains what's missing (setup) or offers to sign in again. */
export default function AuthProblemPage({ error }: { error: ApiError | null }) {
  const setup = error?.code === 'auth_not_configured' || error?.code === 'no_db';

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-br from-green-50 via-blue-50 to-green-100 px-6 text-center">
      <img src="/128.png" alt="" className="mb-6 h-20 w-20" />
      <h1 className="text-4xl font-bold tracking-tight text-primary">Nutrito</h1>
      <p className="mt-2 text-gray-600">Your personal nutrition assistant</p>
      <div className="mt-8 w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-left shadow-lg">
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
      </div>
    </div>
  );
}
