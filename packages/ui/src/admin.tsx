import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { cn } from "./cn";
import { ProgressBar } from "./primitives";

export interface Column<T> {
  key: string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => ReactNode;
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;

export function DataTable<T extends { id: string }>({
  caption,
  columns,
  rows,
  sort,
  onSort,
  emptyLabel,
  sortLabel,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  sort?: SortState;
  onSort?: (key: string) => void;
  emptyLabel: string;
  sortLabel: (header: string) => string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-start text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-surface-2">
          <tr>
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                  className="p-3 text-start font-semibold"
                >
                  {c.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(c.key)}
                      aria-label={sortLabel(c.header)}
                      className="inline-flex min-h-11 items-center gap-1"
                    >
                      {c.header}
                      <span aria-hidden>{active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-surface">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="p-6 text-center text-text-2">
                {emptyLabel}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => (
                  <td key={c.key} className="p-3">
                    {c.render
                      ? c.render(row)
                      : String((row as Record<string, unknown>)[c.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

interface FieldShell {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

function Shell({ id, label, hint, error, children }: FieldShell & { children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-text-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-text">
          <span aria-hidden className="me-1 text-danger">
            ●
          </span>
          {error}
        </p>
      ) : null}
    </div>
  );
}

const control = "min-h-11 w-full rounded-md border bg-surface px-3 text-text";

export function TextField({
  id,
  label,
  hint,
  error,
  className,
  ...rest
}: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") ||
          undefined
        }
        className={cn(control, error ? "border-danger" : "border-border", className)}
        {...rest}
      />
    </Shell>
  );
}

export function SelectField({
  id,
  label,
  hint,
  error,
  options,
  className,
  ...rest
}: FieldShell & {
  options: { value: string; label: string }[];
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Shell id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        className={cn(control, error ? "border-danger" : "border-border", className)}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4">
      <p className="text-sm text-text-2">{label}</p>
      <p className="mt-1 text-fluid-xl font-semibold">{value}</p>
      {hint ? <p className="mt-1 text-xs text-text-2">{hint}</p> : null}
    </div>
  );
}

export interface UploadItem {
  id: string;
  name: string;
  statusLabel: string;
  progress: number;
}

export function UploadQueue({ items, label }: { items: UploadItem[]; label: string }) {
  return (
    <ul aria-label={label} className="grid gap-2">
      {items.map((u) => (
        <li key={u.id} className="rounded-lg border border-border bg-surface p-3">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="truncate font-medium" dir="auto">
              {u.name}
            </span>
            <span className="text-text-2">{u.statusLabel}</span>
          </div>
          <ProgressBar value={u.progress} label={`${u.name} — ${u.statusLabel}`} className="mt-2" />
        </li>
      ))}
    </ul>
  );
}
