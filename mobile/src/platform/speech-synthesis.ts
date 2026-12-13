/**
 * OS text-to-speech for the lookup speaker (#183, mobile spec §8.7):
 * `@capgo/capacitor-speech-synthesis` en-US at rate 0.9, mirroring the
 * extension's on-device `speechSynthesis` fallback (cancel first, flush
 * queue). The plugin wraps the platform synthesizer (AVSpeechSynthesizer
 * on iOS), which WKWebView's own `speechSynthesis` does not reliably
 * expose. Throws when the platform refuses so the speaker can show its
 * failed note; `stopOnDeviceSpeech` never throws.
 *
 * The plugin's promise resolves as soon as the utterance is QUEUED
 * (iOS resolves right after `speak(utterance)`), so callers that need
 * natural-end signalling use `speakOnDeviceWithId` +
 * `addOnDeviceSpeechEndListener` (#223 paragraph loa): the native
 * `end` event (utterance finished) and `error` event (synthesis
 * error, or a cancel surfacing as `didCancel` on iOS) both report
 * through the listener with the utterance id.
 */
import { SpeechSynthesis } from '@capgo/capacitor-speech-synthesis';

export async function speakOnDevice(text: string): Promise<void> {
  await speakOnDeviceWithId(text);
}

/**
 * Speak and resolve with the plugin utterance id. Throws when the
 * platform refuses, exactly like `speakOnDevice`.
 */
export async function speakOnDeviceWithId(text: string): Promise<string> {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new Error('nothing to speak');
  }
  await SpeechSynthesis.cancel().catch(() => undefined);
  const result = await SpeechSynthesis.speak({
    text: trimmed,
    language: 'en-US',
    rate: 0.9,
    queueStrategy: 'Flush',
  });
  return result.utteranceId;
}

export function stopOnDeviceSpeech(): void {
  void SpeechSynthesis.cancel().catch(() => undefined);
}

/**
 * Subscribe to utterance end/error events (#223): the callback gets
 * the finished utterance's id (undefined when the platform payload
 * carries none). Returns an unsubscribe function; registration
 * failures resolve to a no-op unsubscribe so callers never need to
 * guard the listen call.
 */
export function addOnDeviceSpeechEndListener(
  listener: (utteranceId?: string) => void,
): () => void {
  let removed = false;
  const handles: Array<{ remove: () => Promise<void> }> = [];
  const track = (promise: Promise<{ remove: () => Promise<void> }>) => {
    void promise
      .then((handle) => {
        if (removed) {
          void handle.remove().catch(() => undefined);
        } else {
          handles.push(handle);
        }
      })
      .catch(() => undefined);
  };
  track(
    SpeechSynthesis.addListener('end', (event) => {
      listener(event.utteranceId);
    }),
  );
  track(
    SpeechSynthesis.addListener('error', (event) => {
      listener(event.utteranceId);
    }),
  );
  return () => {
    removed = true;
    for (const handle of handles) {
      void handle.remove().catch(() => undefined);
    }
  };
}
