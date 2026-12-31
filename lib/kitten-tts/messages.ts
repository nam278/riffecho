/** Runtime message contract between the extension background and its
 * offscreen Kitten TTS document, shared shape with the mobile local adapter. */

export const KITTEN_TTS_SYNTHESIZE = 'KITTEN_TTS_SYNTHESIZE';

export type KittenTtsSynthRequest = {
  type: typeof KITTEN_TTS_SYNTHESIZE;
  text: string;
  /** Kitten voice name; omitted/unknown uses Eleanor. */
  voice?: string;
};

export type KittenTtsSynthResult =
  | { ok: true; audioBase64: string; mimeType: 'audio/wav' }
  | { ok: false; reason: 'unavailable' | 'failed' };

export type KittenTtsLocalTts = {
  synthesize: (
    text: string,
    options?: { voice?: string },
  ) => Promise<KittenTtsSynthResult>;
};

export function isKittenTtsSynthRequest(
  value: unknown,
): value is KittenTtsSynthRequest {
  return (
    value !== null &&
    typeof value === 'object' &&
    (value as { type?: unknown }).type === KITTEN_TTS_SYNTHESIZE &&
    typeof (value as { text?: unknown }).text === 'string' &&
    ((value as { voice?: unknown }).voice === undefined ||
      typeof (value as { voice?: unknown }).voice === 'string')
  );
}

export function isKittenTtsSynthResult(
  value: unknown,
): value is KittenTtsSynthResult {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const result = value as Record<string, unknown>;
  if (result.ok === true) {
    return (
      typeof result.audioBase64 === 'string' &&
      result.audioBase64.length > 0 &&
      result.mimeType === 'audio/wav'
    );
  }
  return (
    result.ok === false &&
    (result.reason === 'unavailable' || result.reason === 'failed')
  );
}
