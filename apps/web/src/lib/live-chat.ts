import "server-only";
import { rateLimit } from "./ratelimit";
import { adminClient } from "./supabase-server";

export interface ChatMessage {
  id: string;
  name: string;
  body: string;
  at: string;
  mine: boolean;
}
type Fail = { ok: false; status: number; code: string };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const URLISH = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|me|cm|ly|link)\b)/i;
/** A viewer can only chat while their own live session is open (recent heartbeat): the stream access checks already ran. */
const SESSION_FRESH_MS = 90_000;

async function gate(
  slug: string,
  accountId: string,
): Promise<{ ok: true; eventId: string } | Fail> {
  const db = adminClient();
  if (!db || !SLUG.test(slug)) return { ok: false, status: 404, code: "NOT_FOUND" };
  const { data: ev } = await db
    .from("live_events")
    .select("id,status,chat_enabled")
    .eq("slug", slug)
    .maybeSingle();
  if (!ev) return { ok: false, status: 404, code: "NOT_FOUND" };
  if (!ev.chat_enabled) return { ok: false, status: 403, code: "CHAT_OFF" };
  const { data: ls } = await db
    .from("live_sessions")
    .select("id")
    .eq("event_id", ev.id)
    .eq("account_id", accountId)
    .is("ended_at", null)
    .gt("last_heartbeat_at", new Date(Date.now() - SESSION_FRESH_MS).toISOString())
    .limit(1)
    .maybeSingle();
  if (!ls) return { ok: false, status: 403, code: "NOT_WATCHING" };
  return { ok: true, eventId: ev.id };
}

export async function listChat(
  slug: string,
  accountId: string,
  after: string | null,
): Promise<{ ok: true; messages: ChatMessage[] } | Fail> {
  const g = await gate(slug, accountId);
  if (!g.ok) return g;
  const db = adminClient()!;
  let q = db
    .from("live_chat_messages")
    .select("id,account_id,display_name,body,created_at")
    .eq("event_id", g.eventId)
    .is("hidden_at", null);
  if (after && !Number.isNaN(Date.parse(after))) q = q.gt("created_at", after);
  const { data } = await (after
    ? q.order("created_at", { ascending: true }).limit(100)
    : q.order("created_at", { ascending: false }).limit(50));
  const rows = (data ?? []).slice();
  if (!after) rows.reverse();
  return {
    ok: true,
    messages: rows.map((r) => ({
      id: r.id,
      name: r.display_name,
      body: r.body,
      at: r.created_at,
      mine: r.account_id === accountId,
    })),
  };
}

export async function postChat(input: {
  slug: string;
  accountId: string;
  name: string;
  body: string;
}): Promise<{ ok: true } | Fail> {
  const g = await gate(input.slug, input.accountId);
  if (!g.ok) return g;
  const body = input.body.replace(/\s+/g, " ").trim();
  if (body.length < 1 || body.length > 300) return { ok: false, status: 400, code: "INVALID" };
  if (URLISH.test(body)) return { ok: false, status: 400, code: "LINKS_NOT_ALLOWED" };
  const db = adminClient()!;
  const { data: ban } = await db
    .from("live_chat_bans")
    .select("account_id")
    .eq("event_id", g.eventId)
    .eq("account_id", input.accountId)
    .maybeSingle();
  if (ban) return { ok: false, status: 403, code: "CHAT_BANNED" };
  if (
    !(await rateLimit(`chat1:${input.accountId}`, 1, 2_000)).ok ||
    !(await rateLimit(`chat:${input.accountId}`, 20, 60_000)).ok
  )
    return { ok: false, status: 429, code: "RATE_LIMITED" };
  const { error } = await db.from("live_chat_messages").insert({
    event_id: g.eventId,
    account_id: input.accountId,
    display_name: input.name.slice(0, 40) || "?",
    body,
  });
  if (error) return { ok: false, status: 500, code: "UNCONFIGURED" };
  return { ok: true };
}
