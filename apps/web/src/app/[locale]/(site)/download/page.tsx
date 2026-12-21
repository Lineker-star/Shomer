import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { GetTheApp } from "@/components/GetTheApp";
import { InstallSection } from "@/components/InstallSection";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Download" });
  return pageMetadata({ locale, path: "/download", title: t("title") });
}

/** Only https links the owner configured are shown; nothing is promised that is not published. */
const https = (v: string | undefined) => (v && /^https:\/\//.test(v) ? v : null);

export default async function DownloadPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Download" });
  const apk = https(process.env.NEXT_PUBLIC_ANDROID_APK_URL);
  const play = https(process.env.NEXT_PUBLIC_PLAY_STORE_URL);
  const store = https(process.env.NEXT_PUBLIC_APP_STORE_URL);
  const sha = process.env.NEXT_PUBLIC_APK_SHA256?.trim();
  const btn =
    "btn-vivid inline-flex min-h-12 items-center justify-center rounded-full px-6 font-semibold";
  const none = !apk && !play && !store;

  return (
    <div className="mx-auto grid max-w-4xl gap-8">
      <header className="grid gap-2">
        <h1 className="text-fluid-xl font-semibold">{t("title")}</h1>
        <p className="max-w-prose text-text-2">{t("intro")}</p>
      </header>

      <GetTheApp androidUrl={play ?? apk} iosUrl={store} />

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="dl-android" className="card-soft grid content-start gap-3 p-5">
          <h2 id="dl-android" className="text-fluid-base font-semibold">
            {t("android")}
          </h2>
          {play ? (
            <a className={btn} href={play} rel="noopener">
              {t("playStore")}
            </a>
          ) : null}
          {apk ? (
            <>
              <a className={btn} href={apk} rel="noopener" download>
                {t("apk")}
              </a>
              <p className="text-sm text-text-2">{t("apkNote")}</p>
              {sha ? <p className="break-all text-xs text-text-2">SHA-256: {sha}</p> : null}
            </>
          ) : null}
          {!play && !apk ? <p className="text-text-2">{t("androidSoon")}</p> : null}
        </section>

        <section aria-labelledby="dl-ios" className="card-soft grid content-start gap-3 p-5">
          <h2 id="dl-ios" className="text-fluid-base font-semibold">
            {t("ios")}
          </h2>
          {store ? (
            <a className={btn} href={store} rel="noopener">
              {t("appStore")}
            </a>
          ) : (
            <p className="text-text-2">{t("iosSoon")}</p>
          )}
        </section>
      </div>

      {none ? (
        <p className="rounded-lg bg-surface-2 p-4 text-sm text-text-2">{t("webAppNote")}</p>
      ) : null}
      <InstallSection />
    </div>
  );
}
