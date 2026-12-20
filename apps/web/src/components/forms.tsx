import type { ReactNode } from "react";

export const inputClass =
  "min-h-11 w-full rounded-md border border-border bg-bg px-3 text-text placeholder:text-muted";

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-text-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  name,
  value,
  formAction,
}: {
  children: ReactNode;
  name?: string;
  value?: string;
  formAction?: (fd: FormData) => void | Promise<void>;
  variant?: "primary" | "secondary" | "danger";
}) {
  const style = {
    primary: "bg-primary text-bg hover:brightness-110",
    secondary: "border border-border bg-surface-2 text-text hover:border-primary",
    danger: "bg-danger text-bg hover:brightness-110",
  }[variant];
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold ${style}`}
    >
      {children}
    </button>
  );
}

/** Errors use text colour with a danger border (danger text on surfaces fails WCAG AA). */
export function Notice({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
}) {
  const border = { error: "border-danger", success: "border-success", info: "border-border" }[tone];
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-md border ${border} bg-surface p-3 text-sm`}
    >
      {children}
    </p>
  );
}

export function FormCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-md gap-5 rounded-lg border border-border bg-surface p-6">
      <h1 className="text-fluid-lg font-semibold">{title}</h1>
      {children}
    </div>
  );
}
