/**
 * Web Audio playback for provider TTS (v1.30, ticket #109).
 *
 * One shared AudioContext is created/resumed synchronously in the speaker's
 * click gesture. The network round-trip then only decodes and starts a buffer,
 * so the browser's autoplay policy cannot block the answer. Audio bytes stay in
 * memory; nothing is stored.
 */

import { base64ToBytes } from '@/lib/base64';

let sharedContext: AudioContext | null = null;

/** Create or resume the gesture-unlocked context; null when unsupported. */
export function unlockAudioContext(): AudioContext | null {
  if (
    typeof window === 'undefined' ||
    typeof window.AudioContext === 'undefined'
  ) {
    return null;
  }
  if (sharedContext === null) {
    try {
      sharedContext = new window.AudioContext();
    } catch {
      return null;
    }
  }
  if (sharedContext.state === 'suspended') {
    void sharedContext.resume().catch(() => {
      // A later gesture or decode will retry; playback failure falls back.
    });
  }
  return sharedContext;
}

/**
 * Decode base64 audio (the background normalises PCM to WAV) and start it.
 * Throws on empty/invalid audio so the card can fall back to on-device TTS.
 */
export async function playBase64Audio(
  context: AudioContext,
  audioBase64: string,
): Promise<AudioBufferSourceNode> {
  const bytes = base64ToBytes(audioBase64);
  if (bytes.length === 0) {
    throw new Error('no audio bytes');
  }
  const buffer = await context.decodeAudioData(bytes.buffer as ArrayBuffer);
  if (context.state === 'suspended') {
    await context.resume();
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return source;
}
