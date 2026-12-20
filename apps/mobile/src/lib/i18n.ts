import { getLocales } from "expo-localization";
import {
  loadMessages,
  isLocale,
  getLocaleMeta,
  DEFAULT_LOCALE,
  type LocaleCode,
} from "@shomer/i18n";

/** Device language when supported, else English. `ar` flips the layout (I18nManager is set at app start). */
export function deviceLocale(): string {
  const tag = getLocales()[0]?.languageTag ?? DEFAULT_LOCALE;
  const candidates = [
    tag,
    tag.split("-")[0] ?? "",
    tag.startsWith("zh") && /Hant|TW|HK/.test(tag) ? "zh-Hant" : "zh-Hans",
  ];
  return candidates.find((x) => isLocale(x)) ?? DEFAULT_LOCALE;
}

export const locale = deviceLocale() as LocaleCode;
export const isRtl = getLocaleMeta(locale).dir === "rtl";
const tree = loadMessages(locale) as unknown as Record<string, Record<string, string>>;

/** Mobile strings live in the shared catalogue under "Mobile" (en + fr required, others fall back to English). */
export function t(key: string, vars?: Record<string, string | number>): string {
  let s = tree["Mobile"]?.[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
