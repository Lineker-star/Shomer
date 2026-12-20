import { ImageResponse } from "next/og";
import { getTitleDetail } from "@/lib/catalog";

export const alt = "Shomer";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Share cards render the English/original title: the bundled OG font only covers Latin text.
export default async function OgImage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { slug } = await params;
  const res = await getTitleDetail("en", slug);
  const d = res.ok ? res.data : null;
  const title = d?.title ?? "Shomer";
  const latin = /^[\p{Script=Latin}\p{N}\p{P}\p{Z}]+$/u.test(title);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "#0B1020",
        color: "#F4F1EA",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, letterSpacing: 12, color: "#F2A93B" }}>
        SHOMER
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 700, lineHeight: 1.1 }}>
          {latin ? title : "Shomer"}
        </div>
        {d?.tagline && latin ? (
          <div style={{ display: "flex", fontSize: 36, color: "#E8C77A" }}>{d.tagline}</div>
        ) : null}
      </div>
      <div style={{ display: "flex", fontSize: 28, color: "#9AA3B8" }}>
        Guarding hearts. Transforming lives.
      </div>
    </div>,
    size,
  );
}
