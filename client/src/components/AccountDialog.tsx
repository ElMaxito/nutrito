import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { del, get, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { reportError } from '@/lib/notify';

interface Invite { code: string; expiresAt: number }
interface Token { id: string; name: string; createdAt: number; lastUsedAt: number | null }

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error('Could not copy – select the text and copy it manually');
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
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
      <span className="min-w-0">
        <span className="block truncate font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      <Button variant="ghost" size="sm" onClick={onRevoke} aria-label={`Revoke ${title}`}>
        <Trash2 /> Revoke
      </Button>
    </li>
  );
}

function Invites() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const load = useCallback(() => {
    get<Invite[]>('/auth/invites').then(setInvites).catch((e) => reportError(e, 'Could not load invites'));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const link = (code: string) => `${window.location.origin}/?invite=${code}`;
  async function create() {
    try {
      const { code } = await post<Invite>('/auth/invites', {});
      await copy(link(code), 'Invite link');
      load();
    } catch (e) {
      reportError(e, 'Could not create the invite');
    }
  }
  async function revoke(code: string) {
    try {
      await del(`/auth/invites/${encodeURIComponent(code)}`);
      load();
    } catch (e) {
      reportError(e, 'Could not revoke the invite');
    }
  }

  return (
    <Section title="Household invites" hint="Each link works once, for 7 days. The new member gets their own private diary; foods are shared.">
      <Button onClick={create} className="w-full sm:w-auto">Create invite link</Button>
      <ul className="space-y-2">
        {invites.map((i) => (
          <li key={i.code} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-mono text-xs">…{i.code.slice(-8)}</span>
              <span className="block text-xs text-muted-foreground">Expires {date(i.expiresAt)}</span>
            </span>
            <span className="flex flex-none gap-1">
              <Button variant="outline" size="sm" onClick={() => copy(link(i.code), 'Invite link')}><Copy /> Copy</Button>
              <Button variant="ghost" size="sm" onClick={() => revoke(i.code)} aria-label="Revoke invite"><Trash2 /> Revoke</Button>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Tokens() {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    get<Token[]>('/auth/tokens').then(setTokens).catch((e) => reportError(e, 'Could not load tokens'));
  }, []);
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
      reportError(err, 'Could not create the token');
    } finally {
      setBusy(false);
    }
  }
  async function revoke(id: string) {
    try {
      await del(`/auth/tokens/${encodeURIComponent(id)}`);
      load();
    } catch (e) {
      reportError(e, 'Could not revoke the token');
    }
  }

  return (
    <Section title="API tokens" hint="For scripts and agents. A token acts as you: send it as “Authorization: Bearer <token>”.">
      <form onSubmit={create} className="flex gap-2">
        <Input aria-label="Token name" placeholder="Name, e.g. Home script" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create'}</Button>
      </form>
      {fresh && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium">Copy your token now – it is shown only once.</p>
          <code className="block break-all rounded bg-white p-2 text-xs">{fresh}</code>
          <Button variant="outline" size="sm" onClick={() => copy(fresh, 'Token')}><Copy /> Copy token</Button>
        </div>
      )}
      <ul className="space-y-2">
        {tokens.map((t) => (
          <Row
            key={t.id}
            title={t.name}
            detail={`Created ${date(t.createdAt)} · ${t.lastUsedAt ? `last used ${date(t.lastUsedAt)}` : 'never used'}`}
            onRevoke={() => revoke(t.id)}
          />
        ))}
      </ul>
    </Section>
  );
}

function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (next !== confirm) return setError('The new passwords do not match.');
    setBusy(true);
    try {
      await post('/auth/password', { currentPassword: current, newPassword: next });
      setCurrent(''); setNext(''); setConfirm(''); setError('');
      toast.success('Password changed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Change password">
      <form onSubmit={submit} className="space-y-2">
        <Input type="password" aria-label="Current password" placeholder="Current password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Input type="password" aria-label="New password" placeholder="New password (8+ characters)" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
        <Input type="password" aria-label="Confirm new password" placeholder="Confirm new password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant="outline" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</Button>
      </form>
    </Section>
  );
}

/** Household invites, API tokens and password – for built-in sign-in. */
export function AccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Household &amp; account</DialogTitle>
          <DialogDescription>{user?.email}{user?.role ? ` · ${user.role}` : ''}</DialogDescription>
        </DialogHeader>
        {user?.role === 'owner' && <Invites />}
        <Tokens />
        <ChangePassword />
      </DialogContent>
    </Dialog>
  );
}
