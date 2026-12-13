/**
 * OS text-to-speech for the lookup speaker (#183, mobile spec §8.7):
 * `@capgo/capacitor-speech-synthesis` en-US at rate 0.9, mirroring the
 * extension's on-device `speechSynthesis` fallback (cancel first, flush
 * queue). The plugin wraps the platform synthesizer (AVSpeechSynthesizer
 * on iOS), which WKWebView's own `speechSynthesis` does not reliably
 * expose. Throws when the platform refuses so the speaker can show its
 * failed note; `stopOnDeviceSpeech` never throws.
 */
import { SpeechSynthesis } from '@capgo/capacitor-speech-synthesis';

export async function speakOnDevice(text: string): Promise<void> {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new Error('nothing to speak');
  }
  await SpeechSynthesis.cancel().catch(() => undefined);
  await SpeechSynthesis.speak({
    text: trimmed,
    language: 'en-US',
    rate: 0.9,
    queueStrategy: 'Flush',
  });
}

export function stopOnDeviceSpeech(): void {
  void SpeechSynthesis.cancel().catch(() => undefined);
}
