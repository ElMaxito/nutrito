import { useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/PageHeader';
import { invalidate, resetLive } from '@/lib/liveStore';
import type { ImportSummary } from '@/lib/firebaseImport';

export default function ImportPage() {
  const [state, setState] = useState<{ status: 'idle' | 'running' | 'done' | 'error'; message?: string; summary?: ImportSummary }>({
    status: 'idle',
  });

  const run = async () => {
    setState({ status: 'running', message: 'Loading…' });
    try {
      const { importFromFirebase } = await import('@/lib/firebaseImport');
      const summary = await importFromFirebase((message) => setState({ status: 'running', message }));
      resetLive();
      invalidate(() => true);
      setState({ status: 'done', summary });
    } catch (e) {
      setState({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div>
      <PageHeader icon={Upload} title="Import" />
      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-md">
        <p>
          Copy everything from the previous Firebase version of Nutrito – diary, meals, items, goals and weight – into this
          app. Sign in with the Google account you used before. It is safe to run this more than once; nothing is duplicated.
        </p>
        <p className="text-sm text-muted-foreground">
          If sign-in fails with <span className="font-mono">auth/unauthorized-domain</span>, add this site's domain in the
          Firebase console under Authentication → Settings → Authorized domains.
        </p>

        {state.status === 'done' && state.summary ? (
          <div className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-green-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0" />
            <div>
              Imported {state.summary.entries} diary entries, {state.summary.meals} meals, {state.summary.foods} items and{' '}
              {state.summary.weights} weight entries{state.summary.goal ? ' plus your goals' : ''}.{' '}
              <Link href="/diary" className="font-medium underline">Open diary</Link>
            </div>
          </div>
        ) : (
          <Button className="h-12 w-full text-base" onClick={run} disabled={state.status === 'running'}>
            {state.status === 'running' ? <Loader2 className="animate-spin" /> : <Upload />}
            {state.status === 'running' ? state.message : 'Import from Firebase'}
          </Button>
        )}
        {state.status === 'error' && <p className="text-sm text-destructive">Import failed: {state.message}</p>}
      </div>
    </div>
  );
}
