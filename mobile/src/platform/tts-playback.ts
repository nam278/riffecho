/**
 * Web Audio playback for Gemini lookup TTS (#183, mobile spec §8.7) —
 * port of the extension's `features/lookup/tts-playback.ts`. One shared
 * AudioContext is created/resumed synchronously in the speaker's click
 * gesture; the network round-trip then only decodes and starts a buffer,
 * so the WebView autoplay policy cannot block the answer. Audio bytes
 * stay in memory; nothing is stored.
 */
import { base64ToBytes } from '@riff/lib/base64';

import { audioContextCtor } from '@/platform/audio-context';

let sharedContext: AudioContext | null = null;

/** Create or resume the gesture-unlocked context; null when unsupported. */
export function unlockAudioContext(): AudioContext | null {
  const Ctor = audioContextCtor();
  if (Ctor === null) {
    return null;
  }
  if (sharedContext === null) {
    try {
      sharedContext = new Ctor();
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
 * Decode base64 audio (Gemini TTS normalises PCM to WAV) and start it.
 * Throws on empty/invalid audio so the caller can fall back to OS TTS.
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
