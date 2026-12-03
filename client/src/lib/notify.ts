import { toast } from 'sonner';

/** Report a failed (usually background) write to the user. */
export function reportError(error: unknown, message = 'Something went wrong') {
  console.error(message, error);
  toast.error(message, {
    description: error instanceof Error && error.message ? error.message : undefined,
  });
}

/**
 * Firestore write promises only resolve once the server acknowledges them
 * (never, while offline). The local cache is updated immediately, so we don't
 * block the UI on them – we only surface failures.
 */
export function background(promise: Promise<unknown>, message?: string) {
  promise.catch((e) => reportError(e, message ?? 'Could not save your change'));
}
