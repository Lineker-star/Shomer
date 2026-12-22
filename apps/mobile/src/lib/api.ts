import { API_URL } from "./config";
import { supabase } from "./supabase";

let profileId: string | null = null;
export const setApiProfile = (id: string | null) => {
  profileId = id;
};

let deviceId: string | null = null;
export const setApiDevice = (id: string | null) => {
  deviceId = id;
};

/** Auth + context headers for requests made outside `api()` (file downloads). */
export async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(profileId ? { "x-shomer-profile": profileId } : {}),
    ...(deviceId ? { "x-shomer-device": deviceId } : {}),
  };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** Calls the Shomerr web API as the signed-in user (bearer token; the server re-checks everything: access, limits, profile). */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${API_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(profileId ? { "x-shomer-profile": profileId } : {}),
      ...(deviceId ? { "x-shomer-device": deviceId } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { code?: string } } & T;
  if (!res.ok) throw new ApiError(res.status, json.error?.code ?? "ERROR");
  return json;
}

/** Media URLs may be returned relative to the web app. */
export const absolute = (u: string) => (u.startsWith("/") ? `${API_URL}${u}` : u);
