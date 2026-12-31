import type { LegalSlug } from "@/lib/browse";

export type LegalSection = { h: string; p?: string[]; li?: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };
export type LegalDocs = Record<LegalSlug, LegalDoc>;
