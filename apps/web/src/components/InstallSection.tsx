"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@shomer/ui";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

/**
 * Install section (SPEC 9.12): the Install button only appears once the browser has fired
 * `beforeinstallprompt`; otherwise we show platform-specific steps. Store / APK links are added
 * in a later phase and shown only when their URLs are configured.
 */
export function InstallSection() {
  const t = useTranslations("Install");
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    const installed = () => setEvent(null);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", on);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  return (
    <section
      aria-labelledby="install"
      className="hide-in-app grid gap-3 rounded-lg border border-border bg-surface p-6"
    >
      <h2 id="install" className="text-fluid-lg font-semibold">
        {t("title")}
      </h2>
      <p className="text-text-2">{t("body")}</p>
      {event ? (
        <div>
          <Button
            onClick={async () => {
              await event.prompt();
              setEvent(null);
            }}
          >
            {t("button")}
          </Button>
        </div>
      ) : null}
      <ul className="grid gap-2 text-sm text-text-2">
        <li>{t("ios")}</li>
        <li>{t("android")}</li>
        <li>{t("desktop")}</li>
      </ul>
    </section>
  );
}
