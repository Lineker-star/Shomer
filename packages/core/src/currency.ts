/** ISO-4217 minor-unit exponents. Default is 2; XAF/XOF (and others below) have 0 decimals. */
const ZERO_DECIMAL = new Set([
  "XAF",
  "XOF",
  "XPF",
  "JPY",
  "KRW",
  "VND",
  "CLP",
  "PYG",
  "UGX",
  "RWF",
  "GNF",
  "BIF",
  "DJF",
  "KMF",
  "VUV",
]);
const THREE_DECIMAL = new Set(["BHD", "KWD", "OMR", "JOD", "TND", "LYD", "IQD"]);

export function currencyExponent(currency: string): number {
  const c = currency.toUpperCase();
  if (ZERO_DECIMAL.has(c)) return 0;
  if (THREE_DECIMAL.has(c)) return 3;
  return 2;
}

/** Parse a decimal string/number ("4.99", 2000) into integer minor units without float errors. */
export function toMinorUnits(major: string | number, currency: string): number {
  const exp = currencyExponent(currency);
  const text = typeof major === "number" ? major.toFixed(exp + 2) : major.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) throw new RangeError(`Invalid amount: ${String(major)}`);
  const [whole = "0", frac = ""] = text.split(".");
  const padded = (frac + "0".repeat(exp)).slice(0, exp);
  const roundUp = frac.length > exp && Number(frac[exp]) >= 5 ? 1 : 0;
  return Number(whole) * 10 ** exp + (padded ? Number(padded) : 0) + roundUp;
}

export function fromMinorUnits(minor: number, currency: string): number {
  if (!Number.isInteger(minor)) throw new RangeError("Minor units must be an integer");
  return minor / 10 ** currencyExponent(currency);
}

/** Locale-aware money formatting using Intl. `minor` is an integer in minor units. */
export function formatMoney(minor: number, currency: string, locale: string): string {
  const exp = currencyExponent(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: exp,
    maximumFractionDigits: exp,
  }).format(fromMinorUnits(minor, currency));
}
