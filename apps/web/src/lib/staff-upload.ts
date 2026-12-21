import "server-only";
import { getMyRoles } from "./admin/ctx";

export const STAFF_BUCKET = "staff-masters";
export const STAFF_MAX_BYTES = 5 * 1024 ** 3;
export const STAFF_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/flac": "flac",
};
export const STAFF_PROVIDER = "staff-upload";

export async function canUpload(): Promise<boolean> {
  const roles = await getMyRoles();
  return roles.includes("super_admin") || roles.includes("content_admin");
}

export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "untitled";
