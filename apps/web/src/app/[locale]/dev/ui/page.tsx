import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { getEnv } from "@/env";
import { Gallery } from "./Gallery";

/** Development-only design-system gallery (SPEC 7.6). Returns 404 when APP_ENV=production. */
export default async function UiGalleryPage({ params }: { params: Promise<{ locale: string }> }) {
  if (getEnv().APP_ENV === "production") notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  return <Gallery />;
}
