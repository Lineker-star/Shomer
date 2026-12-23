"use client";

import { useEffect, useRef } from "react";

/** Hidden field carrying the browser's IANA time zone, so quiet hours follow the viewer's clock. */
export function TimezoneField({ initial }: { initial?: string | null }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && ref.current) ref.current.value = tz;
    } catch {
      /* keep the stored zone */
    }
  }, []);
  return <input ref={ref} type="hidden" name="timezone" defaultValue={initial ?? ""} />;
}
