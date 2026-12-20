export type Direction = "ltr" | "rtl";

export interface LocaleMeta {
  code: string;
  nativeName: string;
  dir: Direction;
  /** Font family key, resolved in apps/web (next/font). */
  font: "latin" | "arabic";
  /** BCP-47 tag for Intl APIs. */
  intl: string;
}

/** Adding a language = a message file + one entry here + font config (SPEC 8.1). */
export const LOCALES = [
  { code: "en", nativeName: "English", dir: "ltr", font: "latin", intl: "en" },
  { code: "fr", nativeName: "Français", dir: "ltr", font: "latin", intl: "fr" },
  { code: "ar", nativeName: "العربية", dir: "rtl", font: "arabic", intl: "ar" },
] as const satisfies readonly LocaleMeta[];

export type LocaleCode = (typeof LOCALES)[number]["code"];

export const LOCALE_CODES = LOCALES.map((l) => l.code) as readonly LocaleCode[];
export const DEFAULT_LOCALE: LocaleCode = "en";

export function isLocale(value: string): value is LocaleCode {
  return (LOCALE_CODES as readonly string[]).includes(value);
}

export function getLocaleMeta(code: string): LocaleMeta {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0];
}
