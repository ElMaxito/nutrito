import { useEffect, useState, type ReactNode } from 'react';
import { Download, LogOut, Upload, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { get } from '@/lib/api';
import { todayKey } from '@/lib/dates';
import { reportError } from '@/lib/notify';
import { signOut, useAuth } from '@/lib/auth';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AccountDialog } from '@/components/AccountDialog';
import { BottomNavigation } from './BottomNavigation';

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  // Braces matter: an effect must not return scrollTo()'s result – newer
  // browsers return a Promise, which React would then call as cleanup.
  useEffect(() => {
    document.getElementById('main-scroll')?.scrollTo(0, 0);
  }, [location]);
  // Pinned to the viewport (not 100dvh): header and navigation can never scroll away.
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden">
      <header className="z-40 flex h-14 flex-none items-center justify-between border-b border-gray-100 bg-white px-4 pt-[env(safe-area-inset-top)] box-content">
        <span className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-primary">Nutrito</span>
          <span className="text-xs text-muted-foreground" title="Build version">{__APP_VERSION__}</span>
        </span>
        <UserMenu />
      </header>

      <main
        id="main-scroll"
        className="flex-1 overflow-y-auto overscroll-contain bg-gradient-to-br from-green-50/50 via-blue-50/50 to-green-100/50"
      >
        <div className="mx-auto max-w-3xl px-3 pb-6 pt-3 sm:px-6">{children}</div>
      </main>

      <BottomNavigation />
    </div>
  );
}

function UserMenu() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [accountOpen, setAccountOpen] = useState(false);
  if (!user) return null;
  const initial = (user.email || '?').trim().charAt(0).toUpperCase();
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="Account"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-lg font-medium text-white">
          {initial}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium">{user.email}</div>
          <div className="truncate text-xs text-muted-foreground">
            {{ access: 'Signed in via Cloudflare Access', builtin: user.role === 'owner' ? 'Owner' : 'Member', disabled: 'Private single-user mode' }[user.authMode]}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.authMode === 'builtin' && (
          <DropdownMenuItem onSelect={() => setAccountOpen(true)}>
            <Users className="mr-2 h-4 w-4" /> Household &amp; Account
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setLocation('/import')}>
          <Upload className="mr-2 h-4 w-4" /> Import backup
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportData}>
          <Download className="mr-2 h-4 w-4" /> Export my data
        </DropdownMenuItem>
        {user.authMode !== 'disabled' && (
          <DropdownMenuItem onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    {user.authMode === 'builtin' && <AccountDialog open={accountOpen} onOpenChange={setAccountOpen} />}
    </>
  );
}

async function exportData() {
  try {
    const data = await get('/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `nutrito-export-${todayKey()}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    reportError(e, 'Export failed');
  }
}
