const COLORS: Record<string, string> = {
  lantern: "#F2A93B",
  dove: "#BFD7EA",
  olive: "#A8C686",
  star: "#E8C77A",
  shield: "#9FB4E8",
  wave: "#7FD1C7",
  sun: "#FFB86B",
  leaf: "#8FD19E",
};

/** Original avatar set: a colour per avatar id with the profile's initial (decorative; the name is always shown as text). */
export function Avatar({
  avatar,
  name,
  size = 64,
}: {
  avatar: string | null;
  name: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-semibold text-[#0B1020]"
      style={{
        width: size,
        height: size,
        background: COLORS[avatar ?? ""] ?? "#BFD7EA",
        fontSize: size / 2.4,
      }}
    >
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
export const AVATAR_IDS = Object.keys(COLORS);
