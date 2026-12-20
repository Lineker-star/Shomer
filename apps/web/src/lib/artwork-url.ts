export function publicArtworkUrl(baseUrl: string | undefined, key: string): string | null {
  if (!baseUrl) return null;
  return `${baseUrl.replace(/\/$/, "")}/storage/v1/object/public/artwork/${key}`;
}
