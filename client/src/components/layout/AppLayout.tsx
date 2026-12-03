import { useEffect, useState, type ReactNode } from 'react';
import { Download, Globe, HardDrive, LogOut, RotateCcw, Sparkles, Upload, Users } from 'lucide-react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { get, post } from '@/lib/api';
import { todayKey } from '@/lib/dates';
import { reportError } from '@/lib/notify';
import { signOut, useAuth } from '@/lib/auth';
import { createVeganStarterPack } from '@/lib/demoSeed';
import { t as translateGlobal, useI18n } from '@/lib/i18n';
import { resetDemoDataset } from '@/lib/localApi';
import { invalidate, resetLive } from '@/lib/liveStore';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AccountDialog } from '@/components/AccountDialog';
import { BottomNavigation } from './BottomNavigation';
import { InstallPrompt } from './InstallPrompt';

export function AppLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const { t } = useI18n();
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
          {user?.authMode === 'demo' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
              {t('badge.demo')}
            </span>
          ) : user?.authMode === 'local' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
              <HardDrive className="h-3 w-3" /> {t('badge.local')}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground" title="Build version">{__APP_VERSION__}</span>
          )}
        </span>
        <UserMenu />
      </header>

      <main
        id="main-scroll"
        className="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain bg-gradient-to-br from-green-50/50 via-blue-50/50 to-green-100/50"
      >
        <div className="mx-auto max-w-3xl px-3 pb-6 pt-3 sm:px-6">
          <InstallPrompt />
          {children}
        </div>
      </main>

      <BottomNavigation />
    </div>
  );
}

function UserMenu() {
  const { user } = useAuth();
  const { lang, setLang, t } = useI18n();
  const [, setLocation] = useLocation();
  const [accountOpen, setAccountOpen] = useState(false);
  if (!user) return null;
  const initial = user.authMode === 'local' ? 'L' : user.authMode === 'demo' ? 'D' : (user.email || '?').trim().charAt(0).toUpperCase();
  const modeLabel: Record<typeof user.authMode, string> = {
    access: t('menu.mode.access'),
    builtin: user.role === 'owner' ? t('menu.mode.owner') : t('menu.mode.member'),
    disabled: t('menu.mode.disabled'),
    local: t('menu.mode.local'),
    demo: t('menu.mode.demo'),
  };

  const loadStarterPack = async () => {
    try {
      const pack = createVeganStarterPack(Date.now(), lang);
      await post('/import', { foods: pack.foods, meals: pack.meals });
      resetLive();
      invalidate(() => true);
      toast.success(t('menu.starterLoaded', { foods: pack.foods.length, meals: pack.meals.length }));
    } catch (e) {
      reportError(e, t('menu.starterFailed'));
    }
  };

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label={t('menu.accountAria')}
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-500 text-lg font-medium text-white">
          {initial}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-medium">{user.email}</div>
          <div className="truncate text-xs text-muted-foreground">{modeLabel[user.authMode]}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {user.authMode === 'builtin' && (
          <DropdownMenuItem onSelect={() => setAccountOpen(true)}>
            <Users className="mr-2 h-4 w-4" /> {t('menu.householdAccount')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setLang(lang === 'de' ? 'en' : 'de')}>
          <Globe className="mr-2 h-4 w-4" /> {t('menu.language')}: {lang === 'de' ? 'Deutsch → EN' : 'English → DE'}
        </DropdownMenuItem>
        {user.authMode === 'demo' && (
          <DropdownMenuItem
            onClick={() => {
              resetDemoDataset(lang);
              resetLive();
              invalidate(() => true);
              toast.success(t('menu.demoResetToast'));
            }}
          >
            <RotateCcw className="mr-2 h-4 w-4" /> {t('menu.resetDemo')}
          </DropdownMenuItem>
        )}
        {user.authMode !== 'demo' && (
          <DropdownMenuItem onClick={loadStarterPack}>
            <Sparkles className="mr-2 h-4 w-4" /> {t('menu.loadStarter')}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setLocation('/import')}>
          <Upload className="mr-2 h-4 w-4" /> {t('menu.importBackup')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportData}>
          <Download className="mr-2 h-4 w-4" /> {t('menu.exportData')}
        </DropdownMenuItem>
        {(user.authMode === 'access' || user.authMode === 'builtin') && (
          <DropdownMenuItem onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" /> {t('menu.signOut')}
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
    reportError(e, translateGlobal('menu.exportFailed'));
  }
}
