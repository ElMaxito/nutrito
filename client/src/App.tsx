import { Redirect, Route, Switch, useLocation } from 'wouter';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/lib/auth';
import { AppLayout } from '@/components/layout/AppLayout';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/Spinner';
import DiaryPage from '@/pages/diary';
import ProgressPage from '@/pages/progress';
import MealsPage from '@/pages/meals';
import ItemsPage from '@/pages/items';
import ImportPage from '@/pages/import';
import AuthProblemPage from '@/pages/login';

// All pages are part of the main bundle: switching tabs never downloads code.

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
  const { user, loading, error } = useAuth();
  if (loading) return <Spinner className="fixed inset-0" />;
  if (!user) return <AuthProblemPage error={error} />;
  return <AuthedApp />;
}

export default function App() {
  return (
    <AuthProvider>
      <ErrorBoundary>
        <Gate />
      </ErrorBoundary>
      <Toaster position="top-center" richColors closeButton={false} visibleToasts={3} offset={72} />
    </AuthProvider>
  );
}
