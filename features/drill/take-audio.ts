/**
 * Browser adapter from a recorded take to WAV (v1.30, ticket #108).
 *
 * `MediaRecorder` stores WebM/Opus; Gemini's `input_audio` part takes WAV. The
 * pure encoder and channel mixer live in `lib/wav.ts`; this file is the thin
 * `AudioContext` decode wrapper that cannot run in Vitest without a DOM.
 */

import { encodeWavPcm16Mono, mixChannelsToMono } from '@/lib/wav';

type AudioContextFactory = new (
  options?: AudioContextOptions,
) => AudioContext;

function audioContextFactory(): AudioContextFactory | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextFactory })
      .webkitAudioContext;
  return typeof candidate === 'function' ? candidate : null;
}

export async function takeBlobToWav(blob: Blob): Promise<ArrayBuffer> {
  const Factory = audioContextFactory();
  if (Factory === null) {
    throw new Error('audio-context-unavailable');
  }

  const context = new Factory();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const channels = Array.from(
      { length: decoded.numberOfChannels },
      (_, index) => decoded.getChannelData(index),
    );
    return encodeWavPcm16Mono(
      mixChannelsToMono(channels),
      decoded.sampleRate,
    );
  } finally {
    if (context.state !== 'closed') {
      try {
        void context.close().catch(() => {});
      } catch {
        // Closing is best-effort; the decoded buffer is already copied.
      }
    }
  }
}
