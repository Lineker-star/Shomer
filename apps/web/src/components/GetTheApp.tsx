"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type Props = {
  /** Google Play or direct APK link, only when the owner published one (https). */
  androidUrl?: string | null;
  /** App Store link, only when published (https). */
  iosUrl?: string | null;
  /** "hero" sits on the gradient; "card" on a white surface. */
  tone?: "hero" | "card";
};

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true;

/**
 * Android and iPhone/iPad install buttons. A published store/APK link opens directly. Otherwise the button installs
 * the app itself: Android fires the browser's install prompt; iOS has no prompt API, so it shows the exact steps.
 * The installed app opens full-screen from the home screen (display: standalone).
 */
export function GetTheApp({ androidUrl, iosUrl, tone = "card" }: Props) {
  const t = useTranslations("Download");
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [steps, setSteps] = useState<"android" | "ios" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setInstalled(isStandalone());
    const on = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    const done = () => {
      setEvent(null);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", on);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (steps && !d.open) d.showModal();
    if (!steps && d.open) d.close();
  }, [steps]);

  const hero = tone === "hero";
  const btn = hero
    ? "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 font-semibold text-violet-800 shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
    : "btn-vivid inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold";

  async function installAndroid() {
    if (!event) return setSteps("android");
    setBusy(true);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setEvent(null);
    } finally {
      setBusy(false);
    }
  }

  if (installed)
    return (
      <p role="status" className={hero ? "text-white/90" : "text-text-2"}>
        {t("installed")}
      </p>
    );

  return (
    <div className="grid gap-3 sm:flex sm:flex-wrap">
      {androidUrl ? (
        <a className={btn} href={androidUrl} rel="noopener">
          <AndroidIcon />
          {t("forAndroid")}
        </a>
      ) : (
        <button type="button" className={btn} onClick={installAndroid} disabled={busy}>
          <AndroidIcon />
          {busy ? t("installing") : t("forAndroid")}
        </button>
      )}
      {iosUrl ? (
        <a className={btn} href={iosUrl} rel="noopener">
          <AppleIcon />
          {t("forIos")}
        </a>
      ) : (
        <button type="button" className={btn} onClick={() => setSteps("ios")}>
          <AppleIcon />
          {t("forIos")}
        </button>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="install-steps-title"
        onClose={() => setSteps(null)}
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-border bg-surface p-6 text-text shadow-xl backdrop:bg-black/50"
      >
        <h2 id="install-steps-title" className="text-fluid-lg font-semibold">
          {t("stepsTitle")}
        </h2>
        {steps === "ios" ? <p className="mt-2 text-sm text-text-2">{t("openSafari")}</p> : null}
        <ol className="mt-3 grid list-decimal gap-2 ps-5 text-text-2">
          {(steps === "ios"
            ? (["stepsIos1", "stepsIos2", "stepsIos3", "stepsIos4"] as const)
            : (["stepsAndroid1", "stepsAndroid2", "stepsAndroid3"] as const)
          ).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-text-2">{t("stepsNote")}</p>
        <button
          type="button"
          onClick={() => setSteps(null)}
          className="btn-vivid mt-4 inline-flex min-h-11 items-center rounded-full px-6 font-semibold"
        >
          {t("close")}
        </button>
      </dialog>
    </div>
  );
}

function AndroidIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
      <path d="M6 18c0 .55.45 1 1 1h1v3.5a1.5 1.5 0 0 0 3 0V19h2v3.5a1.5 1.5 0 0 0 3 0V19h1c.55 0 1-.45 1-1V8H6v10zM3.5 8A1.5 1.5 0 0 0 2 9.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 3.5 8zm17 0A1.5 1.5 0 0 0 19 9.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 20.5 8zM15.53 2.16l1.3-1.3a.5.5 0 0 0-.71-.71l-1.48 1.48A5.96 5.96 0 0 0 12 1c-.96 0-1.86.23-2.66.63L7.85.15a.5.5 0 0 0-.7.7l1.31 1.31A5.97 5.97 0 0 0 6 7h12c0-1.99-.97-3.75-2.47-4.84zM10 5H9V4h1v1zm5 0h-1V4h1v1z" />
    </svg>
  );
}
function AppleIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor">
      <path d="M16.37 1.43c0 1.14-.46 2.22-1.2 3.01-.8.85-2.1 1.5-3.15 1.42-.13-1.1.4-2.25 1.15-3 .84-.86 2.2-1.5 3.2-1.43zM20.5 17.1c-.55 1.27-.82 1.84-1.53 2.96-1 1.57-2.4 3.52-4.14 3.54-1.55.02-1.95-1-4.05-.99-2.1.01-2.54 1.01-4.09.99-1.74-.02-3.07-1.78-4.07-3.35C-.2 15.9-.5 11.3 1.2 8.7c1.2-1.84 3.1-2.92 4.88-2.92 1.81 0 2.95 1 4.45 1 1.45 0 2.33-1 4.43-1 1.58 0 3.26.86 4.46 2.35-3.92 2.15-3.28 7.75.08 8.97z" />
    </svg>
  );
}
