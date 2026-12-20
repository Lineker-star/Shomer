import { getRequestConfig } from "next-intl/server";
import { isLocale } from "@shomer/i18n";
import ar from "@shomer/i18n/messages/ar.json";
import en from "@shomer/i18n/messages/en.json";
import fr from "@shomer/i18n/messages/fr.json";
import { routing } from "./routing";

const catalogues = { en, fr, ar } as const;

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested && isLocale(requested) ? requested : routing.defaultLocale;
  return { locale, messages: catalogues[locale] };
});
