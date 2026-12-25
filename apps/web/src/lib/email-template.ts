import "server-only";

/** Branded transactional email (table layout + inline CSS so it renders in Gmail, Outlook and phone clients). */
export interface BrandedMail {
  preheader: string;
  heading: string;
  intro: string;
  code: string;
  codeNote: string;
  footer: string;
  site: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function brandedCodeHtml(m: BrandedMail, dir: "ltr" | "rtl" = "ltr"): string {
  const align = dir === "rtl" ? "right" : "left";
  const digits = m.code
    .split("")
    .map(
      (d) =>
        `<td style="padding:0 3px"><div style="width:42px;height:56px;line-height:56px;text-align:center;font-size:30px;font-weight:700;color:#0d0d12;background:#ffffff;border-radius:10px;font-family:Arial,Helvetica,sans-serif">${esc(d)}</div></td>`,
    )
    .join("");
  return `<!doctype html>
<html lang="en" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${esc(m.heading)}</title></head>
<body style="margin:0;padding:0;background:#0d0d12;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(m.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0d0d12"><tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#17171d;border-radius:20px;overflow:hidden;border:1px solid #2a2a35">
    <tr><td align="center" style="padding:28px 24px;background:#1e3a8a;background-image:linear-gradient(120deg,#0b1f4d,#5b21b6 60%,#7c3aed)">
      <img src="${esc(m.site)}/icons/icon-192.png" width="56" height="56" alt="" style="display:block;border-radius:14px;margin:0 auto 10px">
      <div style="font-size:22px;letter-spacing:6px;font-weight:700;color:#ffffff">SHOMERR</div>
    </td></tr>
    <tr><td style="padding:32px 28px 8px;text-align:${align};color:#f5f5f7">
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#ffffff">${esc(m.heading)}</h1>
      <p style="margin:0 0 22px;font-size:16px;line-height:1.55;color:#c9c9d6">${esc(m.intro)}</p>
    </td></tr>
    <tr><td align="center" style="padding:4px 20px 8px">
      <table role="presentation" cellpadding="0" cellspacing="0" style="background:#7c3aed;border-radius:16px"><tr><td style="padding:16px 14px">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:18px 28px 28px;text-align:${align};color:#a1a1b0;font-size:14px;line-height:1.55">${esc(m.codeNote)}</td></tr>
    <tr><td style="padding:18px 28px;border-top:1px solid #2a2a35;text-align:center;color:#8a8a99;font-size:12px;line-height:1.6">
      ${esc(m.footer)}<br><a href="${esc(m.site)}" style="color:#a78bfa;text-decoration:none">${esc(m.site.replace(/^https?:\/\//, ""))}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
