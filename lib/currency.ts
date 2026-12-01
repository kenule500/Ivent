/**
 * ISO 4217 codes for the currency pickers and the mutation validator (FR-001, FR-002).
 *
 * The list comes from the runtime rather than a hand-maintained table, with a
 * small fallback for engines without Intl.supportedValuesOf. Formatting lives in
 * lib/format.ts; this module only normalises and resolves codes.
 */

const FALLBACK_CURRENCY_CODES = [
  "AED", "AUD", "BRL", "BWP", "CAD", "CHF", "CNY", "DKK", "EGP", "ETB",
  "EUR", "GBP", "GHS", "HKD", "ILS", "INR", "JPY", "KES", "KRW", "KWD",
  "MAD", "MUR", "MXN", "NGN", "NOK", "NZD", "PLN", "QAR", "RWF", "SAR",
  "SEK", "SGD", "TRY", "TZS", "UGX", "USD", "XAF", "XOF", "ZAR", "ZMW",
];

let cachedCodes: string[] | null = null;

/** Every supported ISO 4217 code, sorted once per process. */
export function supportedCurrencyCodes(): string[] {
  if (!cachedCodes) {
    try {
      cachedCodes = [...Intl.supportedValuesOf("currency")].sort();
    } catch {
      cachedCodes = [...FALLBACK_CURRENCY_CODES];
    }
  }
  return cachedCodes;
}

/** True when the code is a 3-letter ISO 4217 code this runtime can format. */
export function isSupportedCurrency(code: string | null | undefined): boolean {
  const candidate = code?.trim().toUpperCase();
  if (!candidate || !/^[A-Z]{3}$/.test(candidate)) return false;
  return supportedCurrencyCodes().includes(candidate);
}

/** Uppercase a valid ISO code; null for blank, malformed, or unknown codes. */
export function normalizeCurrencyCode(code: string | null | undefined): string | null {
  const candidate = code?.trim().toUpperCase();
  if (!candidate || !/^[A-Z]{3}$/.test(candidate)) return null;
  return isSupportedCurrency(candidate) ? candidate : null;
}

const DEFAULT_CURRENCY = "USD";

/**
 * The currency an event is priced in: its own code, else the platform default,
 * else the last-resort default. Legacy rows without a currency hit the fallback
 * (FR-008, EC-005).
 */
export function resolveEventCurrency(
  event: { currency?: string | null } | null | undefined,
  platformDefault?: string | null
): string {
  return (
    normalizeCurrencyCode(event?.currency) ??
    normalizeCurrencyCode(platformDefault) ??
    DEFAULT_CURRENCY
  );
}

/** Human name for a currency option, e.g. "Nigerian Naira". */
export function currencyName(code: string): string {
  try {
    const names = new Intl.DisplayNames(undefined, { type: "currency" });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}
