// The currency prefilled for new items. Remembered per device after the first save so
// non-EUR users type "USD" or "CHF" only once; deployments can set VITE_DEFAULT_CURRENCY.

const KEY = 'nutrito:currency';

const clean = (code: unknown) => {
  const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return /^[A-Z]{3}$/.test(c) ? c : '';
};

export function getDefaultCurrency(): string {
  let stored = '';
  try {
    stored = clean(localStorage.getItem(KEY));
  } catch {
    /* storage unavailable */
  }
  return stored || clean(import.meta.env?.VITE_DEFAULT_CURRENCY) || 'EUR';
}

export function rememberCurrency(code: string) {
  const c = clean(code);
  if (!c) return;
  try {
    localStorage.setItem(KEY, c);
  } catch {
    /* storage unavailable */
  }
}
