import { supabase } from "./supabase";

export const KINDS = ["testimony", "prayer", "recommendation", "question"] as const;
export type Kind = (typeof KINDS)[number];

export interface Post {
  id: string;
  kind: Kind;
  name: string;
  body: string;
  createdAt: string;
  likes: number;
  mine: boolean;
  liked: boolean;
  titleSlug: string | null;
  titleName: string | null;
}

/** Public read through the database function (names and text only, never account ids). */
export async function listPosts(kind: Kind | null, profileId: string | null): Promise<Post[]> {
  const { data, error } = await supabase.rpc("community_feed", {
    p_kind: kind ?? undefined,
    p_profile: profileId ?? undefined,
    p_limit: 40,
  });
  if (error) throw new Error(error.message);
  type Row = {
    id: string;
    kind: string;
    name: string;
    body: string;
    created_at: string;
    likes: number | string;
    mine: boolean;
    liked: boolean;
    title_slug: string | null;
    title_name: string | null;
  };
  return ((data ?? []) as Row[]).map((r) => ({
    id: r.id,
    kind: r.kind as Kind,
    name: r.name,
    body: r.body,
    createdAt: r.created_at,
    likes: Number(r.likes),
    mine: r.mine,
    liked: r.liked,
    titleSlug: r.title_slug,
    titleName: r.title_name,
  }));
}

/** The database enforces: no links, 10 posts an hour, no Kids profiles. Returns an error code or null. */
export async function createPost(opts: {
  kind: Kind;
  body: string;
  profileId: string;
  accountId: string;
}): Promise<"LINKS" | "RATE" | "FAILED" | null> {
  const { error } = await supabase.from("community_posts").insert({
    kind: opts.kind,
    body: opts.body.trim(),
    profile_id: opts.profileId,
    account_id: opts.accountId,
  });
  if (!error) return null;
  if (/LINKS_NOT_ALLOWED/.test(error.message)) return "LINKS";
  if (/RATE_LIMITED/.test(error.message)) return "RATE";
  return "FAILED";
}

export async function setLiked(postId: string, profileId: string, liked: boolean): Promise<void> {
  if (liked) await supabase.from("post_likes").upsert({ post_id: postId, profile_id: profileId });
  else await supabase.from("post_likes").delete().eq("post_id", postId).eq("profile_id", profileId);
}

export async function deletePost(id: string): Promise<void> {
  await supabase.from("community_posts").delete().eq("id", id);
}
