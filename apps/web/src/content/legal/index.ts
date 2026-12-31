import type { LegalSlug } from "@/lib/browse";
import { ar } from "./ar";
import { en } from "./en";
import { fr } from "./fr";
import type { LegalDoc, LegalDocs } from "./types";

const DOCS: Record<string, LegalDocs> = { en, fr, ar };

/** Legal text is never machine-translated on the fly: other languages show the English draft and say so to screen readers. */
export function legalDoc(locale: string, slug: LegalSlug): { doc: LegalDoc; lang: string } {
  const own = DOCS[locale];
  return own ? { doc: own[slug], lang: locale } : { doc: en[slug], lang: "en" };
}
