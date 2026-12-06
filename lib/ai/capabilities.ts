/**
 * Provider capability gates (v1.30).
 *
 * Features ask whether the selected provider supports a transport; they never
 * compare provider ids. Gemini is currently the only preset with an OpenAI-
 * compatible audio input and native TTS surface, but adding one is a preset
 * flag, not a branch in a feature.
 */

import type { AiProvider } from './types';

/** The provider accepts base64 audio in a chat `input_audio` part. */
export function providerSupportsAudioInput(provider: AiProvider): boolean {
  return provider.audioInput === true;
}

/** The provider has a native text-to-speech transport (ticket #109). */
export function providerSupportsTts(provider: AiProvider): boolean {
  return provider.tts !== undefined;
}
