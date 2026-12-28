import { NextResponse } from "next/server";
import { r2 } from "@/lib/r2";

/**
 * Public download of the Android app (APK). The file sits in private storage; every request gets a short-lived signed
 * link, so the link people share is always this page's address. Configured by ANDROID_APK_KEY.
 */
export async function GET() {
  const key = process.env.ANDROID_APK_KEY?.trim();
  const store = r2();
  if (!key || !store)
    return NextResponse.json({ error: { code: "NOT_AVAILABLE" } }, { status: 404 });
  const url = await store.presignGet(
    key,
    600,
    "Shomerr.apk",
    "application/vnd.android.package-archive",
  );
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
