"use client";
import { useState, type ReactNode } from "react";
import { formatMoney } from "@shomer/core";
import { cn } from "./cn";
import { Badge, Button, Switch } from "./primitives";

export interface ProfileOption {
  id: string;
  name: string;
  isKids?: boolean;
}

const AVATAR_COLORS = ["bg-primary", "bg-accent-2", "bg-kids-sky", "bg-accent", "bg-kids-leaf"];

export function ProfilePicker({
  profiles,
  label,
  kidsLabel,
  onSelect,
}: {
  profiles: ProfileOption[];
  label: string;
  kidsLabel: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <ul aria-label={label} className="flex flex-wrap justify-center gap-6">
      {profiles.map((p, i) => (
        <li key={p.id}>
          <button
            type="button"
            onClick={() => onSelect?.(p.id)}
            className="group flex w-28 flex-col items-center gap-2 rounded-lg p-2 text-center"
          >
            <span
              aria-hidden
              className={cn(
                "grid size-20 place-items-center rounded-lg text-fluid-xl font-semibold text-bg ring-2 ring-transparent transition group-hover:ring-text",
                AVATAR_COLORS[i % AVATAR_COLORS.length],
              )}
            >
              {[...p.name][0]}
            </span>
            <span className="text-sm">{p.name}</span>
            {p.isKids ? <Badge tone="kids">{kidsLabel}</Badge> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

export interface PinPadLabels {
  title: string;
  digit: (n: number) => string;
  delete: string;
  submit: string;
}

export function PinPad({
  length = 4,
  labels,
  error,
  onSubmit,
}: {
  length?: number;
  labels: PinPadLabels;
  error?: string;
  onSubmit?: (pin: string) => void;
}) {
  const [pin, setPin] = useState("");
  const add = (d: number) => setPin((p) => (p.length < length ? p + d : p));
  return (
    <div className="mx-auto grid w-72 gap-4 text-center">
      <p id="pin-title" className="text-fluid-base font-semibold">
        {labels.title}
      </p>
      <div role="img" aria-labelledby="pin-title" className="flex justify-center gap-3" dir="ltr">
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              "size-4 rounded-full border border-text",
              i < pin.length && "bg-primary border-primary",
            )}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="rounded-md border border-danger px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-2" dir="ltr">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <Button
            key={d}
            variant="secondary"
            size="lg"
            aria-label={labels.digit(d)}
            onClick={() => add(d)}
          >
            {d}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="lg"
          aria-label={labels.delete}
          onClick={() => setPin((p) => p.slice(0, -1))}
        >
          <span aria-hidden>⌫</span>
        </Button>
        <Button variant="secondary" size="lg" aria-label={labels.digit(0)} onClick={() => add(0)}>
          0
        </Button>
        <Button
          size="lg"
          disabled={pin.length < length}
          reason={labels.title}
          onClick={() => {
            onSubmit?.(pin);
            setPin("");
          }}
        >
          {labels.submit}
        </Button>
      </div>
    </div>
  );
}

export function PlanCard({
  name,
  priceMinor,
  currency,
  locale,
  perMonthLabel,
  features,
  current,
  currentLabel,
  ctaLabel,
  onSelect,
  disabledReason,
}: {
  name: string;
  priceMinor: number;
  currency: string;
  locale: string;
  perMonthLabel: (formattedPrice: string) => string;
  features: ReactNode[];
  current?: boolean;
  currentLabel: string;
  ctaLabel: string;
  onSelect?: () => void;
  disabledReason?: string;
}) {
  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-lg border bg-surface p-6",
        current ? "border-primary" : "border-border",
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-fluid-lg font-semibold">{name}</h3>
        {current ? <Badge tone="primary">{currentLabel}</Badge> : null}
      </header>
      <p className="text-fluid-xl font-semibold text-accent">
        {perMonthLabel(formatMoney(priceMinor, currency, locale))}
      </p>
      <ul className="grid gap-2 text-sm text-text-2">
        {features.map((f, i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden className="text-success">
              ✓
            </span>
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <Button
        className="mt-auto"
        variant={current ? "secondary" : "primary"}
        disabled={current || !onSelect || Boolean(disabledReason)}
        reason={disabledReason ?? currentLabel}
        onClick={onSelect}
      >
        {ctaLabel}
      </Button>
    </article>
  );
}

export function DataSaverToggle({
  label,
  usageLabel,
  checked,
  onChange,
}: {
  label: string;
  usageLabel: string;
  checked: boolean;
  onChange?: (v: boolean) => void;
}) {
  return (
    <div className="grid gap-1">
      <Switch id="data-saver" label={label} checked={checked} onChange={onChange} />
      <p className="ps-14 text-xs text-text-2">{usageLabel}</p>
    </div>
  );
}
