"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Skeleton } from "./primitives";
import { cn } from "./cn";

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border p-8 text-center">
      {icon ? <div aria-hidden>{icon}</div> : null}
      <h3 className="text-fluid-base font-semibold">{title}</h3>
      {body ? <p className="max-w-prose text-text-2">{body}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({
  title,
  body,
  retryLabel,
  onRetry,
}: {
  title: string;
  body: string;
  retryLabel: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg border border-danger bg-surface p-8 text-center"
    >
      <h3 className="text-fluid-base font-semibold">{title}</h3>
      <p className="max-w-prose text-text-2">{body}</p>
      <Button variant="secondary" onClick={onRetry} disabled={!onRetry} reason={retryLabel}>
        {retryLabel}
      </Button>
    </div>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" aria-live="polite" className="grid gap-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-6 w-1/3" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

/** Shows only while the browser reports it is offline. Pass `forceVisible` in galleries/tests. */
export function OfflineBanner({
  title,
  hint,
  forceVisible,
}: {
  title: string;
  hint: string;
  forceVisible?: boolean;
}) {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (online && !forceVisible) return null;
  return (
    <div
      role="status"
      className={cn("rounded-md border border-warning bg-surface px-4 py-3 text-sm")}
    >
      <strong className="me-2">{title}</strong>
      <span className="text-text-2">{hint}</span>
    </div>
  );
}
