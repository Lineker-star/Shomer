"use client";

import { useActionState, useRef, useState } from "react";
import { importTitlesAction, type ImportState } from "@/lib/admin/import-actions";

type Labels = {
  drop: string;
  chosen: string;
  validate: string;
  import: string;
  working: string;
  line: string;
  slug: string;
  result: string;
  okRow: string;
  summaryValidate: string;
  summaryImport: string;
  unknownColumns: string;
  warnings: string;
  fileErrors: Record<string, string>;
  rowErrors: Record<string, string>;
};

/** Pick a CSV, check it (nothing is saved), then import the valid rows. The report lists every problem by line. */
export function ImportForm({ locale, labels }: { locale: string; labels: Labels }) {
  const [state, action, pending] = useActionState<ImportState | null, FormData>(
    importTitlesAction,
    null,
  );
  // React resets form fields after an action, so the chosen file is kept in state and re-attached on each submit.
  const [file, setFile] = useState<File | null>(null);
  const name = file?.name ?? null;
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const fe = (c: string) => labels.fileErrors[c.split(":")[0]!] ?? c;

  return (
    <form
      action={(fd) => {
        if (file) fd.set("file", file);
        action(fd);
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="locale" value={locale} />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files[0];
          if (f && input.current) {
            const dt = new DataTransfer();
            dt.items.add(f);
            input.current.files = dt.files;
            setFile(f);
          }
        }}
        className={`grid justify-items-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${over ? "border-primary bg-primary/5" : "border-border bg-surface"}`}
      >
        <p className="text-text-2">{name ? labels.chosen.replace("{name}", name) : labels.drop}</p>
        <input
          ref={input}
          type="file"
          name="file"
          accept=".csv,text/csv"
          aria-label={labels.drop}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          name="intent"
          value="validate"
          disabled={pending}
          className="inline-flex min-h-11 items-center rounded-md border border-border bg-surface px-5 text-sm font-semibold hover:bg-surface-2 disabled:opacity-60"
        >
          {pending ? labels.working : labels.validate}
        </button>
        <button
          type="submit"
          name="intent"
          value="import"
          disabled={pending}
          className="btn-vivid inline-flex min-h-11 items-center rounded-md px-5 text-sm font-semibold disabled:opacity-60"
        >
          {pending ? labels.working : labels.import}
        </button>
      </div>

      {state ? (
        <section
          aria-live="polite"
          className="grid gap-3 rounded-lg border border-border bg-surface p-4"
        >
          {state.fileErrors.length > 0 ? (
            <ul role="alert" className="grid gap-1 text-sm text-danger">
              {state.fileErrors.map((c) => (
                <li key={c}>{fe(c)}</li>
              ))}
            </ul>
          ) : (
            <>
              <p className="font-semibold">
                {(state.mode === "import" ? labels.summaryImport : labels.summaryValidate)
                  .replace("{valid}", String(state.validCount))
                  .replace("{total}", String(state.rows.length))
                  .replace("{created}", String(state.created))
                  .replace("{failed}", String(state.failed))}
              </p>
              {state.unknownColumns.length > 0 ? (
                <p className="text-sm text-text-2">
                  {labels.unknownColumns}: {state.unknownColumns.join(", ")}
                </p>
              ) : null}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="px-2 py-1 text-start">{labels.line}</th>
                      <th className="px-2 py-1 text-start">{labels.slug}</th>
                      <th className="px-2 py-1 text-start">{labels.result}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.rows.map((r) => (
                      <tr key={r.line} className="border-t border-border align-top">
                        <td className="px-2 py-1">{r.line}</td>
                        <td className="px-2 py-1">{r.slug}</td>
                        <td className="px-2 py-1">
                          {r.errors.length === 0 ? (
                            <span className="text-success">{labels.okRow}</span>
                          ) : (
                            <span className="text-danger">
                              {r.errors.map((c) => labels.rowErrors[c] ?? c).join("; ")}
                            </span>
                          )}
                          {r.warnings.length > 0 ? (
                            <span className="ms-2 text-warning">
                              {labels.warnings}:{" "}
                              {r.warnings.map((c) => labels.rowErrors[c] ?? c).join("; ")}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      ) : null}
    </form>
  );
}
