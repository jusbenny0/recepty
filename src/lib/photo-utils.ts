/**
 * Pure URL utility for photo keys.
 * Client and server safe.
 * As per spec: photo_key is a clean key (CDN preparation), URL is assembled in ONE single place.
 * Respects optional NEXT_PUBLIC_CDN_URL (when set: ${CDN}/${key}, otherwise /api/photos/${key}).
 */
export const MAX_FOTEK = 10;

export interface RecipePhoto {
  photo_key: string;
  photo_source: string | null;
  photo_credit: string | null;
}

export function getPhotoUrl(photoKey: string, options?: { thumb?: boolean }): string {
  if (!photoKey) return "";
  const query = options?.thumb ? "?thumb=1" : "";
  const cdnUrl = process.env.NEXT_PUBLIC_CDN_URL?.trim();
  if (cdnUrl) {
    const cleanCdn = cdnUrl.replace(/\/+$/, "");
    return `${cleanCdn}/${encodeURIComponent(photoKey)}${query}`;
  }
  return `/api/photos/${encodeURIComponent(photoKey)}${query}`;
}
