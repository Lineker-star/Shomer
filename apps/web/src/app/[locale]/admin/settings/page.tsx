import { getTranslations, setRequestLocale } from "next-intl/server";
import { getEnv } from "@/env";
import { first, Flash, input, Label, td, th } from "@/components/admin/ui";
import { SubmitButton } from "@/components/forms";
import { saveConfigAction } from "@/lib/admin/actions";
import { requireAdmin } from "@/lib/admin/ctx";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Settings({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { db } = await requireAdmin(locale, ["super_admin"]);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "Admin" });
  const { data } = await db
    .from("app_config")
    .select("key,value,is_public,description")
    .order("key");
  const env = getEnv();
  // Only "is it configured" is shown, never a value.
  const providers: [string, boolean][] = [
    ["Supabase", Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY)],
    [
      "Cloudflare R2",
      Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY),
    ],
    ["Video provider", env.VIDEO_PROVIDER === "mock" ? false : Boolean(env.MEDIA_WORKER_URL)],
    ["NotchPay", Boolean(env.NOTCHPAY_PRIVATE_KEY)],
    ["Resend", Boolean(env.RESEND_API_KEY)],
    ["Turnstile", Boolean(env.TURNSTILE_SECRET_KEY)],
    ["Upstash", Boolean(env.UPSTASH_REDIS_REST_URL)],
  ];
  return (
    <div className="grid max-w-3xl gap-6">
      <h1 className="text-fluid-xl font-semibold">{t("settings.title")}</h1>
      <Flash locale={locale} ok={first(sp.ok)} err={first(sp.err)} />
      <section aria-labelledby="flags" className="grid gap-3">
        <h2 id="flags" className="text-fluid-base font-semibold">
          {t("settings.flags")}
        </h2>
        {(data ?? []).map((c) => (
          <form
            key={c.key}
            action={saveConfigAction}
            className="grid gap-2 rounded-lg border border-border bg-surface p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="key" value={c.key} />
            <div>
              <p className="text-sm font-medium">{c.key}</p>
              {c.description ? <p className="text-xs text-text-2">{c.description}</p> : null}
            </div>
            <div>
              <Label htmlFor={`v-${c.key}`}>{t("settings.value")}</Label>
              <input
                id={`v-${c.key}`}
                name="value"
                defaultValue={JSON.stringify(c.value)}
                className={`${input} font-mono`}
              />
              <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="public"
                  defaultChecked={c.is_public}
                  className="size-5"
                />
                {t("settings.public")}
              </label>
            </div>
            <SubmitButton variant="secondary">{t("settings.save")}</SubmitButton>
          </form>
        ))}
      </section>
      <section aria-labelledby="prov" className="grid gap-3">
        <h2 id="prov" className="text-fluid-base font-semibold">
          {t("settings.providers")}
        </h2>
        <p className="text-sm text-text-2">{t("settings.providerNote")}</p>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full">
            <caption className="sr-only">{t("settings.providers")}</caption>
            <thead className="bg-surface-2">
              <tr>
                <th scope="col" className={th}>
                  {t("common.name")}
                </th>
                <th scope="col" className={th}>
                  {t("common.status")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {providers.map(([name, on]) => (
                <tr key={name}>
                  <td className={td}>{name}</td>
                  <td className={td}>
                    {on ? t("settings.configured") : t("settings.notConfigured")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
