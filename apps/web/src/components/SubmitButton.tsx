"use client";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that shows it is working (and ignores a second tap) until the server has answered. */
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
  const { pending } = useFormStatus();
  const style = {
    primary: "btn-vivid",
    secondary: "border border-border bg-surface-2 text-text hover:border-primary",
    danger: "bg-danger text-bg hover:brightness-110",
  }[variant];
  return (
    <button
      type="submit"
      name={name}
      value={value}
      formAction={formAction}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={(e) => pending && e.preventDefault()}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold aria-disabled:cursor-progress ${style}`}
    >
      {pending ? (
        <span
          aria-hidden
          className="size-4 animate-spin rounded-full border-2 border-current border-e-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}
