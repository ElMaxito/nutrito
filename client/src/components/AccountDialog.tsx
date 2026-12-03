import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { del, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateLocale, t as translateGlobal, useI18n, type Lang } from '@/lib/i18n';
import { reportError } from '@/lib/notify';

interface Invite { code: string; expiresAt: number }
interface Token { id: string; name: string; createdAt: number; lastUsedAt: number | null }

const date = (ms: number, lang: Lang) =>
  new Date(ms).toLocaleDateString(dateLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' });

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(translateGlobal('account.copied', { what }));
  } catch {
    toast.error(translateGlobal('account.copyFailed'));
  }
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-4 first:border-t-0 first:pt-0">
      <div>
        <h3 className="font-semibold">{title}</h3>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Row({ title, detail, onRevoke }: { title: string; detail: string; onRevoke: () => void }) {
  const { t } = useI18n();
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      <Button variant="ghost" size="sm" onClick={onRevoke} aria-label={`${t('account.revoke')} ${title}`}>
        <Trash2 /> {t('account.revoke')}
      </Button>
    </li>
  );
}

function Invites() {
  const { lang, t } = useI18n();
  const [invites, setInvites] = useState<Invite[]>([]);
  const load = useCallback(() => {
    get<Invite[]>('/auth/invites').then(setInvites).catch((e) => reportError(e, t('login.errGeneric')));
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);

  const link = (code: string) => `${window.location.origin}/?invite=${code}`;
  async function create() {
    try {
      const { code } = await post<Invite>('/auth/invites', {});
      await copy(link(code), t('account.inviteLink'));
      load();
    } catch (e) {
      reportError(e, t('login.errGeneric'));
    }
  }
  async function revoke(code: string) {
    try {
      await del(`/auth/invites/${encodeURIComponent(code)}`);
      load();
    } catch (e) {
      reportError(e, t('login.errGeneric'));
    }
  }

  return (
    <Section title={t('account.invitesTitle')} hint={t('account.invitesHint')}>
      <Button onClick={create} className="w-full sm:w-auto">{t('account.createInvite')}</Button>
      <ul className="space-y-2">
        {invites.map((i) => (
          <li key={i.code} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-mono text-xs">…{i.code.slice(-8)}</span>
              <span className="block text-xs text-muted-foreground">{t('account.expires', { date: date(i.expiresAt, lang) })}</span>
            </span>
            <span className="flex flex-none gap-1">
              <Button variant="outline" size="sm" onClick={() => copy(link(i.code), t('account.inviteLink'))}><Copy /> {t('account.copy')}</Button>
              <Button variant="ghost" size="sm" onClick={() => revoke(i.code)} aria-label={t('account.revoke')}><Trash2 /> {t('account.revoke')}</Button>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Tokens() {
  const { lang, t } = useI18n();
  const [tokens, setTokens] = useState<Token[]>([]);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    get<Token[]>('/auth/tokens').then(setTokens).catch((e) => reportError(e, t('login.errGeneric')));
  }, [t]);
  useEffect(() => {
    load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const { token } = await post<{ token: string }>('/auth/tokens', { name });
      setFresh(token);
      setName('');
      load();
    } catch (err) {
      reportError(err, t('login.errGeneric'));
    } finally {
      setBusy(false);
    }
  }
  async function revoke(id: string) {
    try {
      await del(`/auth/tokens/${encodeURIComponent(id)}`);
      load();
    } catch (e) {
      reportError(e, t('login.errGeneric'));
    }
  }

  const mcpUrl = `${window.location.origin}/mcp`;

  return (
    <Section title={t('account.tokensTitle')} hint={t('account.tokensHint')}>
      <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
        <span className="min-w-0">
          <span className="block font-medium text-foreground">{t('account.mcpLabel')}</span>
          <code className="block truncate text-muted-foreground">{mcpUrl}</code>
        </span>
        <Button type="button" variant="outline" size="sm" className="flex-none" onClick={() => copy(mcpUrl, t('account.mcpLabel'))}>
          <Copy /> {t('account.copy')}
        </Button>
      </div>
      <form onSubmit={create} className="flex gap-2">
        <Input aria-label="Token name" placeholder={t('account.tokenPlaceholder')} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={busy}>{busy ? t('account.creating') : t('account.create')}</Button>
      </form>
      {fresh && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium">{t('account.copyTokenOnce')}</p>
          <code className="block break-all rounded bg-white p-2 text-xs">{fresh}</code>
          <Button variant="outline" size="sm" onClick={() => copy(fresh, 'Token')}><Copy /> {t('account.copyToken')}</Button>
        </div>
      )}
      <ul className="space-y-2">
        {tokens.map((tok) => (
          <Row
            key={tok.id}
            title={tok.name}
            detail={`${t('account.created', { date: date(tok.createdAt, lang) })} · ${tok.lastUsedAt ? t('account.lastUsed', { date: date(tok.lastUsedAt, lang) }) : t('account.neverUsed')}`}
            onRevoke={() => revoke(tok.id)}
          />
        ))}
      </ul>
    </Section>
  );
}

function ChangePassword() {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (next !== confirm) return setError(t('account.pwMismatch'));
    setBusy(true);
    try {
      await post('/auth/password', { currentPassword: current, newPassword: next });
      setCurrent(''); setNext(''); setConfirm(''); setError('');
      toast.success(t('account.pwChanged'));
    } catch (err) {
      setError(err instanceof Error ? err.message : t('login.errGeneric'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={t('account.pwTitle')}>
      <form onSubmit={submit} className="space-y-2">
        <Input type="password" aria-label={t('account.pwCurrent')} placeholder={t('account.pwCurrent')} autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Input type="password" aria-label={t('account.pwNew')} placeholder={t('account.pwNew')} autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
        <Input type="password" aria-label={t('account.pwConfirm')} placeholder={t('account.pwConfirm')} autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant="outline" disabled={busy}>{busy ? t('account.pwSaving') : t('account.pwTitle')}</Button>
      </form>
    </Section>
  );
}

/** Household invites, API tokens and password – for built-in sign-in. */
export function AccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('account.title')}</DialogTitle>
          <DialogDescription>
            {user?.email}{user?.role ? ` · ${user.role === 'owner' ? t('menu.mode.owner') : t('menu.mode.member')}` : ''}
          </DialogDescription>
        </DialogHeader>
        {user?.role === 'owner' && <Invites />}
        <Tokens />
        <ChangePassword />
      </DialogContent>
    </Dialog>
  );
}
