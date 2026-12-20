import ar from "../messages/ar.json";
import de from "../messages/de.json";
import en from "../messages/en.json";
import es from "../messages/es.json";
import fr from "../messages/fr.json";
import hi from "../messages/hi.json";
import it from "../messages/it.json";
import pt from "../messages/pt.json";
import ru from "../messages/ru.json";
import sw from "../messages/sw.json";
import zhHans from "../messages/zh-Hans.json";
import zhHant from "../messages/zh-Hant.json";
import type { LocaleCode } from "./locales";

export type Messages = typeof en;
type Tree = { [key: string]: string | Tree };

const catalogues: Record<LocaleCode, Tree> = {
  en,
  fr,
  ar,
  es,
  pt,
  de,
  ru,
  "zh-Hans": zhHans,
  "zh-Hant": zhHant,
  sw,
  hi,
  it,
};

function merge(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = base[k];
    out[k] = typeof v === "object" && typeof b === "object" ? merge(b, v) : v;
  }
  return out;
}

/** English is the source: any key a locale does not translate yet falls back to English (SPEC 8.2). */
export function loadMessages(locale: LocaleCode): Messages {
  return merge(en as Tree, catalogues[locale]) as Messages;
}

export function rawMessages(locale: LocaleCode): Tree {
  return catalogues[locale];
}

/** Flat dotted keys of a message tree. */
export function flattenKeys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === "string"
      ? [prefix ? `${prefix}.${k}` : k]
      : flattenKeys(v, prefix ? `${prefix}.${k}` : k),
  );
}

export function getByKey(tree: Tree, key: string): string | undefined {
  let cur: string | Tree | undefined = tree;
  for (const part of key.split(".")) {
    if (typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return typeof cur === "string" ? cur : undefined;
}
