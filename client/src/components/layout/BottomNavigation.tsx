import { Link, useLocation } from 'wouter';
import { BarChart2, CalendarDays, Package, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const items: Array<{ name: string; href: string; icon: LucideIcon }> = [
  { name: 'Diary', href: '/diary', icon: CalendarDays },
  { name: 'Progress', href: '/stats', icon: BarChart2 },
  { name: 'Meals', href: '/meals', icon: UtensilsCrossed },
  { name: 'Items', href: '/food', icon: Package },
];

export function BottomNavigation() {
  const [location] = useLocation();
  return (
    <nav className="z-40 flex-none border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid h-16 max-w-3xl grid-cols-4">
        {items.map(({ name, href, icon: Icon }) => {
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
              {name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
