import { Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { AppLayout } from '@/components/layout/AppLayout';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/Spinner';
import DiaryPage from '@/pages/diary';
import ProgressPage from '@/pages/progress';
import MealsPage from '@/pages/meals';
import ItemsPage from '@/pages/items';
import ImportPage from '@/pages/import';
import LoginPage from '@/pages/login';
import ShowcasePage from '@/pages/showcase';
import SelfHostPage from '@/pages/self-host';

// All pages are part of the main bundle: switching tabs never downloads code.

const routerBase = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const showcaseIsHome = import.meta.env.VITE_SHOWCASE_LANDING === 'true';

function hasExplicitModeParam() {
  if (typeof window === 'undefined') return false;
  const p = new URLSearchParams(window.location.search);
  return p.has('mode') || p.get('demo') === '1';
}

function AuthedApp() {
  const [location] = useLocation();
  return (
    <AppLayout>
      <ErrorBoundary resetKey={location}>
        <Switch>
          <Route path="/diary" component={DiaryPage} />
          <Route path="/stats" component={ProgressPage} />
          <Route path="/meals" component={MealsPage} />
          <Route path="/food" component={ItemsPage} />
          <Route path="/import" component={ImportPage} />
          <Route>
            <Redirect to="/diary" replace />
          </Route>
        </Switch>
      </ErrorBoundary>
    </AppLayout>
  );
}

function Gate() {
  const [location] = useLocation();
  const { user, loading } = useAuth();

  // Showcase landing page: always available at /showcase, and at / when built
  // for maxito.net/nutrito (unless opened inside the demo iframe or local app).
  if (location === '/showcase' || (showcaseIsHome && (location === '/' || location === '') && !hasExplicitModeParam())) {
    return <ShowcasePage />;
  }
  // Beginner self-hosting guide: public, no sign-in needed.
  if (location === '/self-host') return <SelfHostPage />;

  if (loading) return <Spinner className="fixed inset-0" />;
  if (!user) return <LoginPage />;
  return <AuthedApp />;
}

export default function App() {
  return (
    <I18nProvider>
      <Router base={routerBase}>
        <AuthProvider>
          <ErrorBoundary>
            <Gate />
          </ErrorBoundary>
          <Toaster position="top-center" richColors closeButton={false} visibleToasts={3} offset={72} />
        </AuthProvider>
      </Router>
    </I18nProvider>
  );
}
