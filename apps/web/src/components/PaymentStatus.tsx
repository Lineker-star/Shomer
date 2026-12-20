"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Polls the server for the payment state (the server decides; this only refreshes the page when it changes). */
export function PaymentStatus({
  id,
  initial,
  labels,
}: {
  id: string;
  initial: string;
  labels: { waiting: string; approve: string; offline: string };
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (status !== "pending") return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await fetch(`/api/billing/status/${id}`, { cache: "no-store" });
        setOffline(false);
        if (r.ok) {
          const { status: s } = (await r.json()) as { status: string };
          if (!stop && s !== "pending") {
            setStatus(s);
            router.refresh();
          }
        }
      } catch {
        setOffline(true);
      }
    };
    const timer = setInterval(tick, 3000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [id, status, router]);

  if (status !== "pending") return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid gap-2 rounded-lg border border-border bg-surface p-5"
    >
      <p className="font-semibold">{labels.waiting}</p>
      <p className="text-text-2">{labels.approve}</p>
      {offline ? <p className="text-sm">{labels.offline}</p> : null}
    </div>
  );
}
