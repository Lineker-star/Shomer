import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ButtonLink";

export default function NotFound() {
  const t = useTranslations("Errors");
  return (
    <div className="mx-auto grid max-w-prose gap-3 py-12 text-center">
      <h1 className="text-fluid-xl font-semibold">{t("notFoundTitle")}</h1>
      <p className="text-text-2">{t("notFoundBody")}</p>
      <div>
        <ButtonLink href="/">{t("goHome")}</ButtonLink>
      </div>
    </div>
  );
}
