import { ImageResponse } from "next/og";
import { getTitleDetail } from "@/lib/catalog";

export const alt = "Shomerr";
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
  const title = d?.title ?? "Shomerr";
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
        background: "linear-gradient(135deg, #0b1f4d, #1e3a8a 55%, #6d28d9)",
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", fontSize: 34, letterSpacing: 12, color: "#c4b5fd" }}>
        SHOMERR
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 700, lineHeight: 1.1 }}>
          {latin ? title : "Shomerr"}
        </div>
        {d?.tagline && latin ? (
          <div style={{ display: "flex", fontSize: 36, color: "#ddd6fe" }}>{d.tagline}</div>
        ) : null}
      </div>
      <div style={{ display: "flex", fontSize: 28, color: "#c7d2fe" }}>
        Guarding hearts. Transforming lives.
      </div>
    </div>,
    size,
  );
}
