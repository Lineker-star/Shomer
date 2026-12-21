import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Field, Notice, SubmitButton } from "@/components/forms";
import { first } from "@/lib/auth-errors";
import { createTicketAction, replyTicketAction } from "@/lib/actions/support";
import { pageMetadata } from "@/lib/seo";
import { requireSession } from "@/lib/session";
import { userClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Support" });
  return pageMetadata({ locale, path: "/account/support", title: t("title"), noindex: true });
}

const field =
  "min-h-11 w-full rounded-md border border-border bg-bg px-3 py-2 text-text placeholder:text-muted";

export default async function SupportPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireSession(locale, `/${locale}/account/support`);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Support" });
  const db = await userClient();
  if (!db)
    return (
      <div className="mx-auto max-w-2xl">
        <Notice tone="error">{t("err.generic")}</Notice>
      </div>
    );
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  // RLS: only the caller's own tickets and replies.
  const { data: tickets } = await db
    .from("support_tickets")
    .select("id,subject,status,updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  const openId = first(sp.t);
  const current = openId ? (tickets ?? []).find((x) => x.id === openId) : undefined;
  const [{ data: full }, { data: replies }] = current
    ? await Promise.all([
        db.from("support_tickets").select("body,created_at").eq("id", current.id).single(),
        db
          .from("support_replies")
          .select("id,is_staff,body,created_at")
          .eq("ticket_id", current.id)
          .order("created_at"),
      ])
    : [{ data: null }, { data: null }];
  const err = first(sp.err);
  const ok = first(sp.ok);

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="text-text-2">{t("intro")}</p>
      {err ? (
        <Notice tone="error">
          {t(`err.${["invalid", "rate"].includes(err) ? err : "generic"}`)}
        </Notice>
      ) : null}
      {ok ? <Notice tone="success">{t(ok === "replied" ? "replied" : "created")}</Notice> : null}

      {current && full ? (
        <section
          aria-labelledby="ticket"
          className="grid gap-3 rounded-lg border border-border bg-surface p-4"
        >
          <h2 id="ticket" className="text-lg font-semibold">
            {current.subject}{" "}
            <span className="text-sm font-normal text-text-2">
              · {t(`status.${current.status}`)}
            </span>
          </h2>
          <article className="rounded-md bg-bg p-3 text-sm">
            <p className="mb-1 text-xs text-text-2">
              {t("you")} · {date.format(new Date(full.created_at))}
            </p>
            <p className="whitespace-pre-wrap">{full.body}</p>
          </article>
          {(replies ?? []).map((r) => (
            <article
              key={r.id}
              className={`rounded-md p-3 text-sm ${r.is_staff ? "bg-primary/10" : "bg-bg"}`}
            >
              <p className="mb-1 text-xs text-text-2">
                {r.is_staff ? t("staff") : t("you")} · {date.format(new Date(r.created_at))}
              </p>
              <p className="whitespace-pre-wrap">{r.body}</p>
            </article>
          ))}
          {current.status === "closed" ? (
            <p className="text-sm text-text-2">{t("closedNote")}</p>
          ) : (
            <form action={replyTicketAction} className="grid gap-3">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={current.id} />
              <Field id="reply" label={t("reply")}>
                <textarea
                  id="reply"
                  name="body"
                  required
                  maxLength={5000}
                  rows={4}
                  className={field}
                />
              </Field>
              <div>
                <SubmitButton>{t("send")}</SubmitButton>
              </div>
            </form>
          )}
        </section>
      ) : null}

      <form
        action={createTicketAction}
        className="grid gap-3 rounded-lg border border-border bg-surface p-4"
      >
        <h2 className="text-lg font-semibold">{t("newTitle")}</h2>
        <input type="hidden" name="locale" value={locale} />
        <Field id="subject" label={t("subject")}>
          <input
            id="subject"
            name="subject"
            required
            minLength={3}
            maxLength={120}
            className={field}
          />
        </Field>
        <Field id="body" label={t("message")}>
          <textarea
            id="body"
            name="body"
            required
            minLength={10}
            maxLength={5000}
            rows={5}
            className={field}
          />
        </Field>
        <div>
          <SubmitButton>{t("submit")}</SubmitButton>
        </div>
      </form>

      <section aria-labelledby="mine" className="grid gap-2">
        <h2 id="mine" className="text-lg font-semibold">
          {t("mine")}
        </h2>
        {!tickets || tickets.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface p-4 text-text-2">{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {tickets.map((x) => (
              <li
                key={x.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
              >
                <a
                  className="font-medium text-primary underline"
                  href={`/${locale}/account/support?t=${x.id}`}
                >
                  {x.subject}
                </a>
                <span className="text-text-2">
                  {t(`status.${x.status}`)} · {date.format(new Date(x.updated_at))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
