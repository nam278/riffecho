/**
 * Provider capability gates (v1.30).
 *
 * Features ask whether the selected provider supports a transport; they never
 * compare provider ids. Gemini is currently the only preset with a live
 * transcription session and native TTS surface, but adding one is a preset
 * flag, not a branch in a feature.
 */

import type { AiProvider } from './types';

/** The provider can stream microphone audio for live text (v1.30). */
export function providerSupportsLiveTranscription(
  provider: AiProvider,
): boolean {
  return provider.liveTranscription === 'gemini-live';
}

/** The provider has a native text-to-speech transport (ticket #109). */
export function providerSupportsTts(provider: AiProvider): boolean {
  return provider.tts !== undefined;
}
