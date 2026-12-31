import "server-only";
import type { NextRequest } from "next/server";
import { visitorCountry } from "./country";
import { getActiveProfile, getSession, type Session, type ViewerProfile } from "./session";

/** Session + active profile + device header for the native-app endpoints. */
export async function nativeContext(req: NextRequest): Promise<{
  session: Session;
  profile: ViewerProfile;
  deviceId: string | null;
  country: string;
} | null> {
  const [session, profile] = await Promise.all([getSession(), getActiveProfile()]);
  if (!session || !profile) return null;
  return {
    session,
    profile,
    deviceId: req.headers.get("x-shomer-device"),
    country: visitorCountry(req.headers) ?? "ZZ",
  };
}
