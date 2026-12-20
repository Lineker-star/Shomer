import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-bg hover:bg-primary-hover",
  secondary: "bg-surface-2 text-text border border-border hover:border-primary",
  ghost: "bg-transparent text-text-2 hover:text-text hover:bg-surface-2",
  danger: "bg-danger text-bg hover:brightness-110",
};
const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-6 text-base",
  icon: "min-h-11 min-w-11 px-2",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** A disabled control must say why (SPEC rule 9: no dead buttons). */
  reason?: string;
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  reason,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const generatedId = useId();
  const reasonId = reason && isDisabled ? `${generatedId}-reason` : undefined;
  return (
    <>
      <button
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        aria-describedby={reasonId}
        title={isDisabled ? reason : undefined}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors",
          "disabled:cursor-not-allowed disabled:opacity-60",
          variants[variant],
          sizes[size],
          className,
        )}
        {...rest}
      >
        {loading ? <Spinner /> : null}
        {children}
      </button>
      {reasonId ? (
        <span id={reasonId} className="sr-only">
          {reason}
        </span>
      ) : null}
    </>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent",
        className,
      )}
    />
  );
}

type BadgeTone = "neutral" | "primary" | "success" | "kids";
const tones: Record<BadgeTone, string> = {
  neutral: "bg-surface-2 text-text border border-border",
  primary: "bg-primary text-bg",
  success: "bg-success text-bg",
  kids: "bg-kids-sun text-kids-bg",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Visible on every screen that uses a mock provider (SPEC rule 8). */
export function TestModeBadge({ label }: { label: string }) {
  return (
    <span
      role="status"
      className="inline-flex items-center rounded-sm border border-warning bg-surface px-2 py-0.5 text-xs font-bold tracking-widest text-warning"
    >
      {label}
    </span>
  );
}

export function ProgressBar({
  value,
  label,
  className,
}: {
  /** 0–100 */
  value: number;
  label: string;
  className?: string;
}) {
  const v = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-border", className)}
    >
      <div className="h-full bg-primary" style={{ inlineSize: `${v}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-surface-2", className)} />;
}

export function Switch({
  checked,
  onChange,
  label,
  id,
}: {
  checked: boolean;
  onChange?: (next: boolean) => void;
  label: string;
  id: string;
}) {
  return (
    <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm">
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange?.(e.target.checked)}
      />
      <span
        aria-hidden
        className="relative h-6 w-11 rounded-full border border-border bg-surface-2 transition-colors peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus after:absolute after:start-0.5 after:top-0.5 after:size-4.5 after:rounded-full after:bg-text after:transition-all peer-checked:after:start-5.5 peer-checked:after:bg-bg"
      />
      <span>{label}</span>
    </label>
  );
}
