import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, fetchApi } from './api';
import { resetLive } from './liveStore';
import { getRuntimeMode, isOfflineEngineMode, persistLocalMode } from './runtimeMode';

export type AuthMode = 'access' | 'builtin' | 'disabled' | 'local' | 'demo';

export interface User {
  id: string;
  email: string;
  /** 'access' = Cloudflare Access, 'builtin' = email + password, 'disabled' = private single-user setup. */
  authMode: AuthMode;
  role?: 'owner' | 'member';
}

/** What the sign-in page needs to know while nobody is signed in. */
export interface AuthStatus {
  mode: AuthMode;
  /** False on a fresh built-in deployment: the first visitor creates the owner account. */
  hasUsers: boolean;
  inviteValid?: boolean;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  error: ApiError | null;
  authStatus: AuthStatus | null;
}

const AuthContext = createContext<AuthState & { onAuthenticated: (user: User) => void }>({
  user: null, loading: true, error: null, authStatus: null, onAuthenticated: () => undefined,
});

/** The `?invite=` code of a household invite link. */
export const inviteFromUrl = () => new URLSearchParams(window.location.search).get('invite');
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
 * Asks the API who you are (/api/me). The last known user is used immediately,
 * so the app starts instantly and keeps working offline; the check runs in the
 * background. When nobody is signed in, /api/auth/status tells the sign-in page
 * which form to show.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    const mode = getRuntimeMode();
    if (isOfflineEngineMode(mode)) {
      return {
        user: {
          id: mode,
          email: mode === 'demo' ? 'Interactive Demo' : 'Stored on this device',
          authMode: mode,
          role: 'owner',
        },
        loading: false,
        error: null,
        authStatus: null,
      };
    }
    const user = cachedUser();
    return { user, loading: !user, error: null, authStatus: null };
  });

  /** Called by the sign-in forms once the server has set the session cookie. */
  const onAuthenticated = useCallback((user: User) => {
    remember(user);
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      window.history.replaceState(null, '', url);
    }
    setState({ user, loading: false, error: null, authStatus: null });
  }, []);

  useEffect(() => {
    const mode = getRuntimeMode();
    if (isOfflineEngineMode(mode)) return;
    let cancelled = false;

    fetchApi<User>('GET', '/me')
      .then((user) => {
        if (cancelled) return;
        remember(user);
        setState({ user, loading: false, error: null, authStatus: null });
      })
      .catch(async (error: ApiError) => {
        if (cancelled) return;
        // Offline with a known user: keep going with cached data.
        if (error.code === 'offline' && cachedUser()) {
          return setState((s) => ({ ...s, loading: false }));
        }
        let authStatus: AuthStatus | null = null;
        if (error.status === 401) {
          remember(null);
          resetLive();
          const invite = inviteFromUrl();
          authStatus = await fetchApi<AuthStatus>('GET', `/auth/status${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`).catch(() => null);
        }
        if (!cancelled) setState({ user: null, loading: false, error, authStatus });
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return <AuthContext.Provider value={{ ...state, onAuthenticated }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** For components that only render behind the auth gate. */
export function useUid(): string {
  const { user } = useAuth();
  if (!user) throw new Error('useUid() used outside of an authenticated route');
  return user.id;
}

export async function signOut() {
  const mode = getRuntimeMode();
  if (mode === 'local') {
    persistLocalMode(false);
    resetLive();
    window.location.assign('/?mode=remote');
    return;
  }
  const cachedMode = cachedUser()?.authMode;
  if (cachedMode === 'builtin') await fetchApi('POST', '/auth/logout').catch(() => undefined); // clears the cookie
  remember(null);
  resetLive();
  window.location.assign(cachedMode === 'access' ? '/cdn-cgi/access/logout' : '/');
}
