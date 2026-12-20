import { NextResponse } from "next/server";

/** Android App Links: served only when the signing certificate fingerprint(s) are configured (ANDROID_CERT_SHA256, comma separated). */
export function GET() {
  const prints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i.test(s));
  if (prints.length === 0) return new NextResponse(null, { status: 404 });
  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: process.env.ANDROID_PACKAGE ?? "app.shomer.mobile",
          sha256_cert_fingerprints: prints,
        },
      },
    ],
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
