import { getRequestConfig } from "next-intl/server";
import { isLocale, loadMessages } from "@shomer/i18n";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = requested && isLocale(requested) ? requested : routing.defaultLocale;
  // English is the base; any key missing in a draft locale falls back to English.
  return { locale, messages: loadMessages(locale) };
});
