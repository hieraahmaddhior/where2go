// Photos live in R2 under random keys; this is the only format the app writes or serves.
export const PHOTO_KEY = /^[0-9a-f-]{36}\.(webp|jpg)$/;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

// Trusts the file's bytes, not the browser's claimed type.
export function photoType(bytes: Uint8Array): "webp" | "jpg" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}
