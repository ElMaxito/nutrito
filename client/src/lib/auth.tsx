import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, fetchApi } from './api';
import { resetLive } from './liveStore';

export interface User {
  id: string;
  email: string;
  /** 'access' = Cloudflare Access, 'disabled' = private single-user setup. */
  authMode: 'access' | 'disabled';
}

interface AuthState {
  user: User | null;
  loading: boolean;
  error: ApiError | null;
}

const AuthContext = createContext<AuthState>({ user: null, loading: true, error: null });
const STORAGE_KEY = 'nutrito:me:v2';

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
 * Asks the API who you are (/api/me; identity comes from Cloudflare Access).
 * The last known user is used immediately, so the app starts instantly and
 * keeps working offline; the check runs in the background.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const user = cachedUser();
    return { user, loading: !user, error: null };
  });

  useEffect(() => {
    let cancelled = false;

    fetchApi<User>('GET', '/me')
      .then((user) => {
        if (cancelled) return;
        remember(user);
        setState({ user, loading: false, error: null });
      })
      .catch((error: ApiError) => {
        if (cancelled) return;
        // Offline with a known user: keep going with cached data.
        if (error.code === 'offline' && cachedUser()) {
          return setState((s) => ({ ...s, loading: false }));
        }
        setState({ user: null, loading: false, error });
      });

    return () => {
      cancelled = true;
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
  const access = cachedUser()?.authMode === 'access';
  remember(null);
  resetLive();
  window.location.assign(access ? '/cdn-cgi/access/logout' : '/');
}
