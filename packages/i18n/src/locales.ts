export type Direction = "ltr" | "rtl";
export type FontKey = "latin" | "arabic" | "sc" | "tc" | "devanagari";

export interface LocaleMeta {
  code: string;
  nativeName: string;
  dir: Direction;
  /** Font family key, resolved in apps/web (next/font). Cyrillic is covered by the latin key (Inter). */
  font: FontKey;
  /** BCP-47 tag for Intl APIs. */
  intl: string;
  /** "complete" = reviewed by a human speaker; "draft" = machine/agent draft, flagged for review (SPEC 8.2). */
  status: "complete" | "draft";
}

/** Adding a language = a message file + one entry here + font config (SPEC 8.1). */
export const LOCALES = [
  { code: "en", nativeName: "English", dir: "ltr", font: "latin", intl: "en", status: "complete" },
  { code: "fr", nativeName: "Français", dir: "ltr", font: "latin", intl: "fr", status: "complete" },
  { code: "ar", nativeName: "العربية", dir: "rtl", font: "arabic", intl: "ar", status: "draft" },
  { code: "es", nativeName: "Español", dir: "ltr", font: "latin", intl: "es", status: "draft" },
  { code: "pt", nativeName: "Português", dir: "ltr", font: "latin", intl: "pt", status: "draft" },
  { code: "de", nativeName: "Deutsch", dir: "ltr", font: "latin", intl: "de", status: "draft" },
  { code: "ru", nativeName: "Русский", dir: "ltr", font: "latin", intl: "ru", status: "draft" },
  {
    code: "zh-Hans",
    nativeName: "简体中文",
    dir: "ltr",
    font: "sc",
    intl: "zh-Hans",
    status: "draft",
  },
  {
    code: "zh-Hant",
    nativeName: "繁體中文",
    dir: "ltr",
    font: "tc",
    intl: "zh-Hant",
    status: "draft",
  },
  { code: "sw", nativeName: "Kiswahili", dir: "ltr", font: "latin", intl: "sw", status: "draft" },
  { code: "hi", nativeName: "हिन्दी", dir: "ltr", font: "devanagari", intl: "hi", status: "draft" },
  { code: "it", nativeName: "Italiano", dir: "ltr", font: "latin", intl: "it", status: "draft" },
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
