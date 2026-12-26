"use client";
import { useEffect, useState } from "react";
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
  const [shareUrl, setShareUrl] = useState("");
  useEffect(() => setShareUrl(window.location.href), []);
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
      {/* WhatsApp is how most people share in Cameroon: one tap opens it with the link ready to send. */}
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${title} — ${shareUrl}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-surface-2 px-4 text-sm font-medium text-text hover:border-primary lg:inline-flex"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden fill="currentColor">
          <path d="M12 2a10 10 0 0 0-8.600 15.100L2 22l5-1.300A10 10 0 1 0 12 2zm5.200 14c-.2.600-1.200 1.200-1.700 1.200-.500.100-1.100.100-1.800-.100-.400-.100-1-.300-1.700-.600-3-1.300-4.900-4.300-5-4.500-.100-.200-1.200-1.600-1.200-3s.800-2.100 1-2.400c.300-.300.600-.300.800-.300h.600c.200 0 .400 0 .600.500l.800 2c.100.200.100.300 0 .500l-.300.400-.400.500c-.100.100-.300.300-.100.600.200.300.800 1.300 1.700 2.100 1.100 1 2.100 1.300 2.400 1.500.300.100.500.100.700-.100l.900-1.100c.200-.300.400-.200.600-.100l1.900.900c.300.100.500.200.500.300.100.200.100.800-.100 1.400z" />
        </svg>
        WhatsApp
      </a>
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
