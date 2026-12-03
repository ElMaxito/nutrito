import { getRuntimeMode } from './runtimeMode';
import { localFetchApi } from './localApi';

/** Errors from the API. `code` distinguishes e.g. an expired session. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Call the API (Cloudflare Worker + D1, or the local-first / demo browser engine). */
export async function fetchApi<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const mode = getRuntimeMode();
  if (mode === 'local' || mode === 'demo') {
    return localFetchApi<T>(mode, method, path, body);
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      // Cloudflare Access redirects expired sessions to its login page;
      // don't follow that cross-origin redirect, report it instead.
      redirect: 'manual',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'You appear to be offline.', 'offline');
  }
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    throw new ApiError(401, 'Your session expired – sign in again.', 'signin');
  }
  // No JSON at all means there is no API on this deployment (e.g. static-only hosting).
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(res.status, 'No API on this deployment.', 'no_api');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`, data?.code);
  return data as T;
}

export const api = fetchApi;

export const get = <T>(path: string) => api<T>('GET', path);
export const put = <T>(path: string, body: unknown) => api<T>('PUT', path, body);
export const post = <T>(path: string, body: unknown) => api<T>('POST', path, body);
export const del = <T>(path: string) => api<T>('DELETE', path);
