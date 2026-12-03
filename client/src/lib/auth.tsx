import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, fetchApi, setBackend, type Backend } from './api';
import { resetLive } from './liveStore';

export interface User {
  id: string;
  email: string;
  /** 'access' = Cloudflare Access, 'disabled' = private single-user setup, 'firebase' = fallback. */
  authMode: 'access' | 'disabled' | 'firebase';
}

interface AuthState {
  user: User | null;
  loading: boolean;
  error: ApiError | null;
}

const AuthContext = createContext<AuthState>({ user: null, loading: true, error: null });
const STORAGE_KEY = 'nutrito:me:v2';

const backendOf = (user: User): Backend => (user.authMode === 'firebase' ? 'firebase' : 'cloudflare');

function cachedUser(): User | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function remember(user: User | null) {
  const previous = cachedUser();
  if (previous && previous.id !== user?.id) resetLive();
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Figures out which backend this deployment has and who you are:
 * - Cloudflare: the API answers /api/me (identity from Cloudflare Access).
 * - Firebase fallback: no API here (e.g. Vercel) → Google sign-in via Firebase.
 * The last known user is used immediately, so the app starts instantly and
 * keeps working offline; the check runs in the background.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const user = cachedUser();
    if (user) setBackend(backendOf(user));
    return { user, loading: !user, error: null };
  });

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const useFirebase = async () => {
      setBackend('firebase');
      const firebase = await import('./backend/firebase');
      if (cancelled) return;
      unsubscribe = firebase.watchUser((fbUser) => {
        if (fbUser) {
          const user: User = { ...fbUser, authMode: 'firebase' };
          remember(user);
          setState({ user, loading: false, error: null });
        } else {
          remember(null);
          setState({ user: null, loading: false, error: new ApiError(401, 'Sign in with your Google account.', 'firebase_signin') });
        }
      });
    };

    fetchApi<User>('GET', '/me')
      .then((user) => {
        setBackend('cloudflare');
        remember(user);
        setState({ user, loading: false, error: null });
      })
      .catch((error: ApiError) => {
        if (cancelled) return;
        if (error.code === 'no_api') return useFirebase();
        // Offline with a known user: keep going with cached data.
        if (error.code === 'offline' && cachedUser()) {
          if (cachedUser()!.authMode === 'firebase') return useFirebase();
          return setState((s) => ({ ...s, loading: false }));
        }
        setState({ user: null, loading: false, error });
      });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** For components that only render behind the auth gate. */
export function useUid(): string {
  const { user } = useAuth();
  if (!user) throw new Error('useUid() used outside of an authenticated route');
  return user.id;
}

export async function signOut() {
  const firebase = cachedUser()?.authMode === 'firebase';
  remember(null);
  resetLive();
  if (firebase) {
    await (await import('./backend/firebase')).signOut();
    window.location.assign('/');
  } else {
    window.location.assign('/cdn-cgi/access/logout');
  }
}
