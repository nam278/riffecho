/**
 * Shared `AudioContext` constructor lookup for the platform layer: older
 * WebKit needs the `webkit` prefix, everything else exposes the standard
 * name. One cast in one place.
 */
export function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return ctor ?? null;
}
