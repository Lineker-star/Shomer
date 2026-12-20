import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

const styles = {
  primary: "bg-primary text-bg hover:brightness-110",
  secondary: "border border-border bg-surface-2 text-text hover:border-primary",
} as const;

/** A link that looks like a Button (navigation must be an <a>, not a <button>). */
export function ButtonLink({
  href,
  variant = "primary",
  children,
}: {
  href: string;
  variant?: keyof typeof styles;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 items-center justify-center rounded-md px-5 text-sm font-semibold transition ${styles[variant]}`}
    >
      {children}
    </Link>
  );
}
