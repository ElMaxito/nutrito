import { Link, useLocation } from 'wouter';
import { BarChart2, CalendarDays, Package, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const items: Array<{ key: TranslationKey; href: string; icon: LucideIcon }> = [
  { key: 'nav.diary', href: '/diary', icon: CalendarDays },
  { key: 'nav.progress', href: '/stats', icon: BarChart2 },
  { key: 'nav.meals', href: '/meals', icon: UtensilsCrossed },
  { key: 'nav.items', href: '/food', icon: Package },
];

export function BottomNavigation() {
  const [location] = useLocation();
  const { t } = useI18n();
  return (
    <nav className="z-40 flex-none border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid h-16 max-w-3xl grid-cols-4">
        {items.map(({ key, href, icon: Icon }) => {
          const active = location === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center justify-center gap-1 text-xs transition-colors',
                active ? 'bg-gray-50 font-medium text-primary' : 'text-gray-500 hover:bg-gray-50',
              )}
              onClick={() => {
                if (active) document.getElementById('main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <Icon className="h-6 w-6" />
              {t(key)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
