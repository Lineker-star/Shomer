import { getTranslations, setRequestLocale } from "next-intl/server";
import { UploadCenter } from "@/components/admin/UploadCenter";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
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

export default async function UploadPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale, ["super_admin", "content_admin"]);
  const t = await getTranslations({ locale, namespace: "Admin.upload" });
  const tt = await getTranslations({ locale, namespace: "Types" });
  const keys = [
    "type",
    "drop",
    "start",
    "clear",
    "titleCol",
    "fileCol",
    "statusCol",
    "waiting",
    "uploading",
    "queued",
    "failed",
    "cancelled",
    "cancel",
    "retry",
    "open",
    "badType",
    "tooLarge",
    "note",
    "empty",
    "errSession",
    "errStart",
    "errUpload",
    "errComplete",
    "errOffline",
    "autoPublish",
    "publish",
    "published",
    "publishFailed",
    "kidsFirst",
    "coverDone",
    "waitingForConnection",
    "willContinue",
  ] as const;
  return (
    <div className="grid max-w-5xl gap-5">
      <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
      <p className="max-w-prose text-text-2">{t("intro")}</p>
      <UploadCenter
        supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
        anonKey={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""}
        types={TYPES.map((v) => ({ value: v, label: tt(v) }))}
        labels={
          Object.fromEntries(keys.map((k) => [k, t(k)])) as Record<(typeof keys)[number], string>
        }
      />
    </div>
  );
}
