/** Pure billing rules: transaction states, subscription phases, reminders, price selection. */
export type TxStatus =
  "pending" | "succeeded" | "failed" | "cancelled" | "refunded" | "disputed" | "expired";

/** Allowed transitions. `succeeded` is only reachable from pending/expired (late confirmation), never from failed. */
const TRANSITIONS: Record<TxStatus, TxStatus[]> = {
  pending: ["succeeded", "failed", "cancelled", "expired"],
  expired: ["succeeded"],
  succeeded: ["refunded", "disputed"],
  disputed: ["refunded", "succeeded"],
  failed: [],
  cancelled: [],
  refunded: [],
};

export function canTransition(from: TxStatus, to: TxStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const GRACE_DAYS_DEFAULT = 3;
export const PENDING_RECONCILE_AFTER_MIN = 10;
export const PENDING_EXPIRE_AFTER_MIN = 60;
export const INTERVAL_DAYS = { month: 30, year: 365 } as const;
export type Interval = keyof typeof INTERVAL_DAYS;

export type SubPhase = "active" | "grace" | "expired";

/** Where a subscription is in its life right now (the database job applies the same rule). */
export function subscriptionPhase(
  sub: { currentPeriodEnd: Date; cancelAtPeriodEnd: boolean },
  now: Date,
  graceDays = GRACE_DAYS_DEFAULT,
): SubPhase {
  if (now < sub.currentPeriodEnd) return "active";
  if (sub.cancelAtPeriodEnd) return "expired";
  const graceEnd = new Date(sub.currentPeriodEnd.getTime() + graceDays * 86_400_000);
  return now < graceEnd ? "grace" : "expired";
}

/** Which renewal reminder is due: 3 days or 1 day before the period ends. */
export function reminderDue(periodEnd: Date, now: Date): "3d" | "1d" | null {
  const ms = periodEnd.getTime() - now.getTime();
  if (ms <= 0) return null;
  if (ms <= 86_400_000) return "1d";
  if (ms <= 3 * 86_400_000) return "3d";
  return null;
}

export interface PriceRow {
  currency: string;
  country: string | null;
  interval: Interval;
  amountMinor: number;
}

/** Country-specific price wins over the currency's general price. */
export function pickPrice(
  prices: PriceRow[],
  currency: string,
  interval: Interval,
  country?: string | null,
): PriceRow | null {
  const mine = prices.filter((p) => p.currency === currency && p.interval === interval);
  return (
    mine.find((p) => country && p.country === country) ??
    mine.find((p) => p.country === null) ??
    null
  );
}

const CURRENCY_BY_COUNTRY: Record<string, string> = {
  CM: "XAF",
  GA: "XAF",
  CG: "XAF",
  TD: "XAF",
  CF: "XAF",
  GQ: "XAF",
  SN: "XOF",
  CI: "XOF",
  BF: "XOF",
  ML: "XOF",
  NE: "XOF",
  TG: "XOF",
  BJ: "XOF",
  GW: "XOF",
  NG: "NGN",
  KE: "KES",
  GH: "GHS",
  ZA: "ZAR",
  US: "USD",
  GB: "GBP",
  FR: "EUR",
  DE: "EUR",
  IT: "EUR",
  ES: "EUR",
  PT: "EUR",
  BE: "EUR",
  NL: "EUR",
};

/** The currency to show: an explicit choice if available, else the viewer's country, else the first available. */
export function chooseCurrency(
  available: string[],
  requested?: string | null,
  country?: string | null,
): string | null {
  if (available.length === 0) return null;
  const want = [
    requested?.toUpperCase(),
    country ? CURRENCY_BY_COUNTRY[country.toUpperCase()] : undefined,
  ];
  return want.find((c): c is string => Boolean(c) && available.includes(c!)) ?? available[0]!;
}

/** Same logical purchase attempt within the same hour reuses one key, so a double click cannot double charge. */
export function checkoutIdempotencyKey(parts: {
  accountId: string;
  kind: string;
  target: string;
  now: Date;
}): string {
  const hour = Math.floor(parts.now.getTime() / 3_600_000);
  return `co:${parts.accountId}:${parts.kind}:${parts.target}:${hour}`;
}
