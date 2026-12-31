import { getTranslations } from "next-intl/server";
import { Avatar } from "@/components/Avatar";
import { Notice, SubmitButton } from "@/components/forms";
import { SafetyMenu, SafetyNotice } from "@/components/SafetyMenu";
import { Link } from "@/i18n/navigation";
import { deleteCommentAction, likeCommentAction, postCommentAction } from "@/lib/actions/community";
import { publicClient } from "@/lib/supabase";
import { userClient } from "@/lib/supabase-server";

/** A title's discussion. Everyone can read it; only signed-in viewers can post, like or delete (staff can delete any). */
export async function Comments({
  locale,
  slug,
  signedIn,
  profileId,
  isKids,
  isStaff,
  status,
}: {
  locale: string;
  slug: string;
  signedIn: boolean;
  profileId: string | null;
  isKids: boolean;
  isStaff: boolean;
  status?: string;
}) {
  const t = await getTranslations({ locale, namespace: "Community" });
  const pub = publicClient();
  const { data: title } = (await pub
    ?.from("titles")
    .select("id")
    .eq("slug", slug)
    .maybeSingle()) ?? { data: null };
  if (!title) return null;
  const db = signedIn ? await userClient() : pub;
  const { data: rows, error } = (await db?.rpc("title_comments_list", {
    p_title: title.id,
    p_profile: profileId ?? undefined,
    p_limit: 50,
  })) ?? { data: null, error: { message: "unconfigured" } };
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const note =
    status === "invalid"
      ? t("errInvalid")
      : status === "links"
        ? t("errLinks")
        : status === "rate"
          ? t("errRate")
          : null;
  return (
    <section id="discussion" aria-labelledby="discussion-h" className="grid max-w-3xl gap-4">
      <h2 id="discussion-h" className="text-fluid-lg font-semibold">
        {t("title")}
      </h2>
      <SafetyNotice locale={locale} {...(status ? { status } : {})} />
      {note ? <Notice tone="error">{note}</Notice> : null}
      {status === "ok" ? <Notice tone="success">{t("posted")}</Notice> : null}
      {!signedIn ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-text-2">
          <Link
            href={`/sign-in?next=${encodeURIComponent(`/${locale}/title/${slug}`)}`}
            className="text-primary underline underline-offset-4"
          >
            {t("signInToJoin")}
          </Link>
        </p>
      ) : isKids ? (
        <p className="rounded-lg border border-border bg-surface p-4 text-text-2">
          {t("kidsNotice")}
        </p>
      ) : (
        <form action={postCommentAction} className="grid gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor="comment-body" className="text-sm font-medium">
            {t("label")}
          </label>
          <textarea
            id="comment-body"
            name="body"
            required
            maxLength={1000}
            rows={3}
            placeholder={t("placeholder")}
            className="min-h-24 w-full rounded-md border border-border bg-bg px-3 py-2 text-text placeholder:text-muted"
          />
          <div>
            <SubmitButton>{t("post")}</SubmitButton>
          </div>
        </form>
      )}
      {error ? (
        <p role="alert" className="text-danger">
          {t("loadError")}
        </p>
      ) : !rows || rows.length === 0 ? (
        <p className="text-text-2">{t("empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {rows.map((c) => (
            <li key={c.id} className="grid gap-2 rounded-lg border border-border bg-surface p-4">
              <div className="flex items-center gap-3">
                <Avatar name={c.name} avatar={c.avatar} size={36} />
                <div className="min-w-0">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-text-2">{fmt.format(new Date(c.created_at))}</p>
                </div>
              </div>
              <p className="whitespace-pre-line break-words">{c.body}</p>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {signedIn && profileId ? (
                  <form action={likeCommentAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="intent" value={c.liked ? "unlike" : "like"} />
                    <button
                      type="submit"
                      aria-pressed={c.liked}
                      className={`min-h-11 rounded-full border px-4 ${c.liked ? "border-primary bg-primary/15" : "border-border"}`}
                    >
                      <span aria-hidden>👍</span> {t("like")} · {Number(c.likes)}
                    </button>
                  </form>
                ) : (
                  <span className="text-text-2">
                    <span aria-hidden>👍</span> {Number(c.likes)}
                  </span>
                )}
                {c.mine || isStaff ? (
                  <form action={deleteCommentAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      type="submit"
                      className="min-h-11 px-2 text-primary underline underline-offset-4"
                    >
                      {t("delete")}
                    </button>
                  </form>
                ) : null}
                {signedIn && profileId && !isKids && !c.mine ? (
                  <SafetyMenu locale={locale} kind="comment" id={c.id} slug={slug} />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
