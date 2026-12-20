"use server";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEFAULT_LOCALE, isLocale } from "@shomer/i18n";
import { requirePartner } from "../partner";
import { adminClient } from "../supabase-server";

const TYPES = [
  "film",
  "series",
  "music_video",
  "kids_film",
  "kids_series",
  "documentary",
  "teaching",
  "short",
  "trailer",
] as const;
const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
};
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;

const schema = z.object({
  title: z.string().min(1).max(200),
  type: z.enum(TYPES),
  originalLocale: z.string().regex(/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/),
  year: z.number().int().min(1900).max(2100).nullable(),
  synopsis: z.string().max(4000).nullable(),
  rightsHolder: z.string().min(1).max(200),
  rightsNotes: z.string().max(2000).nullable(),
  masterLink: z
    .string()
    .max(500)
    .refine((v) => /^https:\/\/\S+$/.test(v))
    .nullable(),
});

/** Create or edit a submission (id "new" creates). `intent=submit` sends it for review. A partner can never publish. */
export async function saveSubmissionAction(fd: FormData) {
  return save(fd, false);
}

/** Same as save, then sends the submission for review. */
export async function submitSubmissionAction(fd: FormData) {
  return save(fd, true);
}

async function save(fd: FormData, submit: boolean) {
  const l = str(fd, "locale");
  const locale = isLocale(l) ? l : DEFAULT_LOCALE;
  const { db, partner } = await requirePartner(locale);
  const id = str(fd, "id");
  const back = `/${locale}/partner/${id || "new"}`;
  const year = str(fd, "year");
  const parsed = schema.safeParse({
    title: str(fd, "title"),
    type: fd.get("type"),
    originalLocale: str(fd, "originalLocale") || "en",
    year: year ? Number.parseInt(year, 10) : null,
    synopsis: opt(fd, "synopsis"),
    rightsHolder: str(fd, "rightsHolder"),
    rightsNotes: opt(fd, "rightsNotes"),
    masterLink: opt(fd, "masterLink"),
  });
  if (!parsed.success) redirect(`${back}?err=invalid`);
  const v = parsed.data;

  const row: Record<string, unknown> = {
    title: v.title,
    type: v.type,
    original_locale: v.originalLocale,
    year: v.year,
    synopsis: v.synopsis,
    rights_holder: v.rightsHolder,
    rights_notes: v.rightsNotes,
    master_link: v.masterLink,
    status: submit ? "submitted" : undefined,
  };
  if (row.status === undefined) delete row.status;

  let subId = id;
  if (!id || id === "new") {
    const { data, error } = await db
      .from("partner_submissions")
      .insert({ ...(row as object), partner_id: partner.id } as never)
      .select("id")
      .single();
    if (error || !data) redirect(`${back}?err=failed`);
    subId = data.id;
  } else {
    if (!z.uuid().safeParse(id).success) redirect(`/${locale}/partner`);
    const { data, error } = await db
      .from("partner_submissions")
      .update(row as never)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    // RLS only lets a partner edit their own draft / changes-requested submissions.
    if (error || !data) redirect(`${back}?err=locked`);
  }

  // Evidence goes to the private bucket under partners/<partner_id>/ (service role, after ownership was proven above).
  const file = fd.get("evidence");
  if (file instanceof File && file.size > 0) {
    const ext = EVIDENCE_TYPES[file.type];
    const admin = adminClient();
    if (!ext || file.size > 10 * 1024 * 1024 || !admin)
      redirect(`/${locale}/partner/${subId}?err=upload`);
    const path = `partners/${partner.id}/${randomUUID()}.${ext}`;
    const up = await admin.storage
      .from("rights-evidence")
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type });
    if (up.error) redirect(`/${locale}/partner/${subId}?err=upload`);
    await db.from("partner_submissions").update({ evidence_path: path }).eq("id", subId);
  }
  redirect(`/${locale}/partner/${subId}?ok=${submit ? "submitted" : "saved"}`);
}
