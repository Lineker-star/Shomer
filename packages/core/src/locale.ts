const RTL = new Set(["ar", "he", "fa", "ur"]);

export function isRtlLocale(locale: string): boolean {
  return RTL.has(locale.split("-")[0]!.toLowerCase());
}

/** Display fallback chain (SPEC 8.3): profile locale -> en -> original language. */
export function fallbackChain(profileLocale: string, originalLocale: string): string[] {
  return [...new Set([profileLocale, "en", originalLocale])];
}

export function pickTranslation<T extends { locale: string }>(
  items: readonly T[],
  chain: readonly string[],
): T | undefined {
  for (const locale of chain) {
    const hit = items.find((i) => i.locale === locale);
    if (hit) return hit;
  }
  return undefined;
}
