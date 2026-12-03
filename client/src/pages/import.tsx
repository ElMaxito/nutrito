import { useRef, useState } from 'react';
import { CheckCircle2, FileJson, Loader2, Upload } from 'lucide-react';
import { Link } from 'wouter';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { post } from '@/lib/api';
import { t as translateGlobal, useI18n } from '@/lib/i18n';
import { invalidate, resetLive } from '@/lib/liveStore';

// Restore a JSON file exported from Nutrito ("Export my data"). The server import is
// idempotent (same ids = same rows), so running it twice, or after a failure, is safe.

interface Backup {
  foods: unknown[];
  entries: unknown[];
  meals: unknown[];
  weights: unknown[];
  goal: unknown | null;
}

const list = (v: unknown, what: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Error(`"${what}" should be a list – this doesn't look like a Nutrito backup.`);
  return v;
};

/** Validate a parsed file; throws a user-readable message. */
export function parseBackup(text: string): Backup {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(translateGlobal('import.errInvalidJson'));
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(translateGlobal('import.errNotBackup'));
  const backup: Backup = {
    foods: list(raw.foods, 'foods'),
    entries: list(raw.entries, 'entries'),
    meals: list(raw.meals, 'meals'),
    weights: list(raw.weights, 'weights'),
    goal: raw.goal && typeof raw.goal === 'object' && !Array.isArray(raw.goal) ? raw.goal : null,
  };
  if (!backup.foods.length && !backup.entries.length && !backup.meals.length && !backup.weights.length && !backup.goal) {
    throw new Error(translateGlobal('import.errEmpty'));
  }
  return backup;
}

const chunks = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

type Phase = 'pick' | 'ready' | 'importing' | 'done';

export default function ImportPage() {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>('pick');
  const [fileName, setFileName] = useState('');
  const [backup, setBackup] = useState<Backup | null>(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setBackup(null);
    setFileName(file.name);
    try {
      setBackup(parseBackup(await file.text()));
      setPhase('ready');
    } catch (e) {
      setPhase('pick');
      setError(e instanceof Error ? e.message : t('login.errGeneric'));
    }
  };

  const run = async () => {
    if (!backup) return;
    setError('');
    // Foods first, then the diary that refers to them.
    const batches: Array<Partial<Record<keyof Backup, unknown>>> = [
      ...chunks(backup.foods, 500).map((foods) => ({ foods })),
      ...chunks(backup.entries, 1000).map((entries) => ({ entries })),
      ...chunks(backup.meals, 200).map((meals) => ({ meals })),
      ...chunks(backup.weights, 1000).map((weights) => ({ weights })),
      ...(backup.goal ? [{ goal: backup.goal }] : []),
    ];
    setProgress({ done: 0, total: batches.length });
    setPhase('importing');
    try {
      for (const [i, batch] of batches.entries()) {
        await post('/import', batch);
        setProgress({ done: i + 1, total: batches.length });
      }
      resetLive();
      invalidate(() => true);
      setPhase('done');
    } catch (e) {
      setPhase('ready');
      setError(t('import.errFailed', { msg: e instanceof Error ? e.message : t('login.errGeneric') }));
    }
  };

  const rows = backup && [
    [t('import.rowItems'), backup.foods.length],
    [t('import.rowEntries'), backup.entries.length],
    [t('import.rowMeals'), backup.meals.length],
    [t('import.rowWeights'), backup.weights.length],
    [t('import.rowGoals'), backup.goal ? t('common.yes') : t('common.no')],
  ];

  return (
    <div>
      <PageHeader icon={Upload} title={t('import.title')} />
      <div className="space-y-4 rounded-xl border border-gray-100 bg-white p-5 shadow-md">
        {phase === 'done' ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-green-600" />
            <p className="font-medium">{t('import.doneTitle')}</p>
            <p className="text-sm text-muted-foreground">
              {rows!.map(([label, n]) => `${label}: ${n}`).join(' · ')}
            </p>
            <Button asChild className="h-11">
              <Link href="/diary">{t('import.goToDiary')}</Link>
            </Button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {t('import.descBefore')}
              <strong>{t('import.descStrong')}</strong>
              {t('import.descAfter')}
            </p>
            <input
              ref={input}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button type="button" variant="outline" className="h-11 w-full" disabled={phase === 'importing'} onClick={() => input.current?.click()}>
              <FileJson /> {fileName && backup ? fileName : t('import.chooseFile')}
            </Button>

            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-destructive">{error}</p>}

            {backup && (
              <>
                <dl className="divide-y divide-gray-100 rounded-lg border border-gray-100 text-sm">
                  {rows!.map(([label, n]) => (
                    <div key={label} className="flex justify-between px-3 py-2">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium tabular-nums">{n}</dd>
                    </div>
                  ))}
                </dl>
                <Button type="button" className="h-12 w-full text-base" disabled={phase === 'importing'} onClick={() => void run()}>
                  {phase === 'importing' ? (
                    <>
                      <Loader2 className="animate-spin" /> {t('import.importing', { done: progress.done, total: progress.total })}
                    </>
                  ) : (
                    t('import.submit')
                  )}
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
