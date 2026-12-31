"use client";
import { useEffect, useState } from "react";

/** A date in the visitor's own time zone. The server renders it in UTC first, then the browser corrects it. */
export function LocalTime({
  iso,
  locale,
  dateOnly,
  className,
}: {
  iso: string;
  locale: string;
  dateOnly?: boolean;
  className?: string;
}) {
  const [zone, setZone] = useState<string | undefined>("UTC");
  useEffect(() => setZone(undefined), []);
  const text = new Intl.DateTimeFormat(locale, {
    ...(dateOnly ? { day: "numeric", month: "long" } : { dateStyle: "medium", timeStyle: "short" }),
    timeZone: zone,
  }).format(new Date(iso));
  return (
    <time dateTime={iso} className={className}>
      {text}
      {zone && !dateOnly ? " UTC" : ""}
    </time>
  );
}
