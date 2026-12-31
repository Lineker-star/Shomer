"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@shomer/ui";

/** Registers the service worker (production builds only) and offers a safe reload when an update is ready. */
export function PwaClient() {
  const t = useTranslations("PwaUpdate");
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const accepted = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // The first install also takes control of the page. Reloading then would throw away whatever a new visitor is typing
    // or submitting, so only an update the visitor accepted reloads.
    const onControllerChange = () => {
      if (!accepted.current) return;
      accepted.current = false;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed" && navigator.serviceWorker.controller)
              setWaiting(worker);
          });
        });
      })
      .catch(() => {
        /* the site works without a service worker */
      });
    return () =>
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
  }, []);

  if (!waiting) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-20 z-40 lg:bottom-4 mx-auto flex max-w-md items-center justify-between gap-3 rounded-lg border border-border bg-surface-2 p-3 shadow-lg"
    >
      <span className="text-sm">{t("available")}</span>
      <Button
        onClick={() => {
          accepted.current = true;
          waiting.postMessage({ type: "SKIP_WAITING" });
        }}
      >
        {t("reload")}
      </Button>
    </div>
  );
}
