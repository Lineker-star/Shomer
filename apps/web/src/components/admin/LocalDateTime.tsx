"use client";
import { useEffect, useRef, useState } from "react";
import { input } from "./input-class";

const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Date and time in the editor's own time zone. The form receives the exact moment (ISO, UTC) under `name`. */
export function LocalDateTime({
  id,
  name,
  value,
  required,
  hint,
}: {
  id: string;
  name: string;
  value?: string | null;
  required?: boolean;
  /** Text before the time zone name, e.g. "Your time zone". */
  hint: string;
}) {
  const field = useRef<HTMLInputElement>(null);
  const [iso, setIso] = useState(value ?? "");
  const [zone, setZone] = useState("");
  useEffect(() => {
    // Only the browser knows the zone, so the visible value is filled in after hydration.
    if (field.current && value) field.current.value = toLocal(value);
    setIso(value ?? "");
    setZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, [value]);
  return (
    <>
      <input
        ref={field}
        id={id}
        type="datetime-local"
        required={required}
        aria-describedby={`${id}-zone`}
        onChange={(e) => {
          const d = new Date(e.target.value);
          setIso(e.target.value && !Number.isNaN(d.getTime()) ? d.toISOString() : "");
        }}
        className={input}
      />
      <input type="hidden" name={name} value={iso} />
      <p id={`${id}-zone`} className="mt-1 min-h-4 text-xs text-text-2">
        {zone ? `${hint}: ${zone}` : ""}
      </p>
    </>
  );
}
