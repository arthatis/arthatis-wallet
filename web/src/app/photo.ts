// Profile photos, pure helpers (no DOM, so they can be unit tested). A photo is a 256 px square JPEG stored as
// base64 without the data: prefix. It lives inside the encrypted profile record and inside each shared wallet's
// encrypted member profile, so the server only ever holds ciphertext. Same limits as the phone.
export const PHOTO_SIDE = 256;
export const PHOTO_MAX_BYTES = 60 * 1024;
/** JPEG qualities tried in order; the first whose file fits PHOTO_MAX_BYTES wins. */
export const PHOTO_QUALITIES = [0.8, 0.65, 0.5] as const;

/** Largest centered square of a w×h image as [x, y, side], in source pixels. */
export function centerSquare(w: number, h: number): [number, number, number] {
  const side = Math.min(w, h);
  return [Math.floor((w - side) / 2), Math.floor((h - side) / 2), side];
}

/** Decoded size of a base64 string, in bytes. */
export function b64Bytes(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

/** Image source for a stored photo, or null when there is none. */
export const photoSrc = (b64: string | null | undefined): string | null => (b64 ? `data:image/jpeg;base64,${b64}` : null);

/** Best JPEG for the size limit: the highest quality that fits, as bare base64; null when even the lowest is too big. */
export function fitPhoto(toDataUrl: (quality: number) => string): string | null {
  for (const q of PHOTO_QUALITIES) {
    const url = toDataUrl(q);
    const b64 = url.slice(url.indexOf(",") + 1);
    if (b64Bytes(b64) <= PHOTO_MAX_BYTES) return b64;
  }
  return null;
}
