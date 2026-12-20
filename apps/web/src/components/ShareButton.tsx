"use client";
import { useState } from "react";
import { Button } from "@shomer/ui";

export function ShareButton({
  label,
  copiedLabel,
  title,
}: {
  label: string;
  copiedLabel: string;
  title: string;
}) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* user cancelled the share sheet */
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={share}>
        {label}
      </Button>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
      {copied ? (
        <span aria-hidden className="text-sm text-text-2">
          {copiedLabel}
        </span>
      ) : null}
    </>
  );
}
