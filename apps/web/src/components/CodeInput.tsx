"use client";

/** Six-digit code field that submits itself as soon as the sixth digit is typed or pasted. */
export function CodeInput({ id, className }: { id: string; className: string }) {
  return (
    <input
      id={id}
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9 ]{6,7}"
      maxLength={7}
      required
      autoFocus
      className={className}
      onChange={(e) => {
        if (e.currentTarget.value.replace(/\D/g, "").length === 6)
          e.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
