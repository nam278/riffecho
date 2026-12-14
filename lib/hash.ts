/**
 * FNV-1a 32-bit, hex padded — the one hash used to keep local cache
 * keys small. Shared by the AI answer cache (`lib/storage`) and the
 * feature-level cache keys that feed it; pure and dependency-free so
 * every surface (extension, background, mobile) can import it.
 */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
