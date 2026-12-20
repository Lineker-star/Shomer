import { NextResponse } from "next/server";

/** iOS universal links: served only when APPLE_TEAM_ID is configured. Opens title pages in the app. */
export function GET() {
  const team = process.env.APPLE_TEAM_ID ?? "";
  if (!/^[A-Z0-9]{10}$/.test(team)) return new NextResponse(null, { status: 404 });
  const appId = `${team}.${process.env.IOS_BUNDLE_ID ?? "app.shomer.mobile"}`;
  return NextResponse.json(
    {
      applinks: {
        details: [{ appIDs: [appId], components: [{ "/": "/*/title/*" }, { "/": "/title/*" }] }],
      },
    },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
