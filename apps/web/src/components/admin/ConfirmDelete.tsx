import type { ReactNode } from "react";
import { SubmitButton } from "../forms";

/** A delete form that stays folded away and needs its box ticked. Works without JavaScript; the server checks the tick again. */
export function ConfirmDelete({
  action,
  fields,
  label,
  help,
  confirm,
}: {
  action: (fd: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  help: ReactNode;
  confirm: string;
}) {
  return (
    <details className="rounded-lg border border-danger p-4">
      <summary className="fold inline-flex min-h-11 cursor-pointer items-center font-medium">
        {label}
      </summary>
      <form action={action} className="mt-2 grid gap-3">
        {Object.entries(fields).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <p className="text-sm text-text-2">{help}</p>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" required className="size-5" />
          {confirm}
        </label>
        <div>
          <SubmitButton variant="danger">{label}</SubmitButton>
        </div>
      </form>
    </details>
  );
}
