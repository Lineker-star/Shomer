import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { Notice } from "../forms";

export const input =
  "min-h-11 w-full rounded-md border border-border bg-bg px-3 text-sm text-text placeholder:text-muted";
export const th = "px-3 py-2 text-start text-sm font-medium text-text-2";
export const td = "px-3 py-2 align-top text-sm";

const OK_MESSAGE: Record<string, string> = {
  published: "titles.published",
  unpublished: "titles.unpublished",
  override: "titles.overrideDone",
  approved: "rights.approved",
  blocked: "rights.blocked",
  granted: "users.granted",
  revoked: "users.revoked",
  verified: "security.verified",
  videoAdded: "video.added",
  priceSaved: "finance.saved",
  refunded: "finance.refunded",
  batchCreated: "finance.created",
  subsAdded: "video.subsAdded",
  subsUploaded: "video.subsUploaded",
  subsApproved: "video.subsApproved",
  partnerInvited: "partners.invited",
  reviewed: "partners.reviewed",
  ticketReplied: "support.replied",
  ticketUpdated: "support.updated",
};

/** Result banner driven by ?ok= / ?err= (set by the server actions). */
export async function Flash({ locale, ok, err }: { locale: string; ok?: string; err?: string }) {
  const t = await getTranslations({ locale, namespace: "Admin" });
  if (err) {
    const known = ["wrongCode"].includes(err) ? `security.${err}` : `errors.${err}`;
    return <Notice tone="error">{t.has(known) ? t(known) : t("errors.generic")}</Notice>;
  }
  if (ok) {
    const key = OK_MESSAGE[ok];
    return <Notice tone="success">{key && t.has(key) ? t(key) : t("common.saved")}</Notice>;
  }
  return null;
}

export function Panel({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-3 rounded-lg border border-border bg-surface p-4"
    >
      <h2 id={id} className="text-fluid-base font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm text-text-2">
      {children}
    </label>
  );
}

export const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

export const fmtDate = (locale: string, v: string | null | undefined) =>
  v
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(v),
      )
    : "—";

/** datetime-local value from an ISO string (UTC). */
export const toLocalInput = (v: string | null | undefined) => (v ? v.slice(0, 16) : "");
