import { getTranslations } from "next-intl/server";
import { paymentsInTestMode } from "@/lib/billing";

/** Mock payment providers must always say so (SPEC 10.4). */
export async function TestModeBanner({ locale }: { locale: string }) {
  if (!paymentsInTestMode()) return null;
  const t = await getTranslations({ locale, namespace: "Billing" });
  return (
    <p
      role="status"
      className="rounded-md border-2 border-warning bg-surface p-3 text-sm font-semibold"
    >
      {t("testMode")}
    </p>
  );
}
