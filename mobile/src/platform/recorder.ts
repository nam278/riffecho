/**
 * Take recorder over `getUserMedia` + `MediaRecorder` (mobile spec §8.5,
 * spike #170). DOM-only, no React: the hook in `state/use-recorder.ts` owns
 * lifecycle; this module owns the stream, the analyser level feed and the
 * recorder handle. The blob lives in memory only — never persisted.
 *
 * MIME order follows §8.5's platform split: iOS prefers `audio/mp4`
 * (older iOS Safari has no usable webm recorder; the spike verified
 * `audio/mp4` on iOS 27.2 WebView), Android prefers webm/opus.
 */
import { Capacitor } from '@capacitor/core';

import {
  collectRecorderChunk,
  recordedDurationMs,
  stopRecorder,
  type RecorderHandle as LibRecorderHandle,
} from '@riff/lib/recorder';

/** Per-platform MIME preference (§8.5); web/other falls back webm-first. */
export const RECORDING_MIME_ORDERS: Record<string, readonly string[]> = {
  ios: ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'],
  android: ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'],
  web: ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'],
};

export const LEVEL_SAMPLE_MS = 100;
export const WAVEFORM_BARS = 24;
const ANALYSER_FFT_SIZE = 256;

export type RecordingResult = {
  blob: Blob;
  mimeType: string;
  durationMs: number;
};

export type RecordingHandle = {
  /** The live mic stream (the speech engine attaches to the same take). */
  stream: MediaStream;
  /** Subscribe to ~10Hz RMS levels in 0..1. Returns the unsubscribe fn. */
  onLevel: (listener: (level: number) => void) => () => void;
  stop: () => Promise<RecordingResult>;
  cancel: () => void;
};

/**
 * First supported recording MIME for the platform order, or '' for the
 * platform default when none is supported.
 */
export function pickRecordingMime(
  isSupported: (mime: string) => boolean,
  platform: string = 'ios',
): string {
  const order = RECORDING_MIME_ORDERS[platform] ?? RECORDING_MIME_ORDERS.web!;
  for (const mime of order) {
    if (isSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/** RMS level of unsigned-8-bit analyser samples (128 = silence), in 0..1. */
export function rmsLevel(samples: ArrayLike<number>): number {
  if (samples.length === 0) {
    return 0;
  }
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const deviation = (samples[index] ?? 128) - 128;
    sum += deviation * deviation;
  }
  const rms = Math.sqrt(sum / samples.length);
  return Math.min(1, rms / 128);
}

/** Rolling waveform window: append `level`, keep the newest `size` bars. */
export function pushLevel(
  bars: readonly number[],
  level: number,
  size = WAVEFORM_BARS,
): number[] {
  const next = [...bars, Math.max(0, Math.min(1, level))];
  return next.length > size ? next.slice(next.length - size) : next;
}

function audioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return ctor ?? null;
}

export async function startRecording(): Promise<RecordingHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      // §8.5 mobile constraints (the extension records raw for fidelity;
      // mobile feeds both playback and recognition from this one take).
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: { ideal: 1 },
    },
  });

  const listeners = new Set<(level: number) => void>();
  let context: AudioContext | null = null;
  let sampler: number | null = null;
  let tornDown = false;

  const teardown = () => {
    if (tornDown) {
      return;
    }
    tornDown = true;
    if (sampler !== null) {
      window.clearInterval(sampler);
      sampler = null;
    }
    listeners.clear();
    if (context !== null && context.state !== 'closed') {
      void context.close().catch(() => undefined);
    }
    context = null;
    for (const track of stream.getTracks()) {
      track.stop();
    }
  };

  try {
    const Ctor = audioContextCtor();
    if (Ctor !== null) {
      context = new Ctor();
      void context.resume().catch(() => undefined);
      const analyser = context.createAnalyser();
      analyser.fftSize = ANALYSER_FFT_SIZE;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      sampler = window.setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        const level = rmsLevel(samples);
        for (const listener of listeners) {
          listener(level);
        }
      }, LEVEL_SAMPLE_MS);
    }

    const mime = pickRecordingMime(
      (candidate) =>
        typeof MediaRecorder !== 'undefined' &&
        typeof MediaRecorder.isTypeSupported === 'function'
          ? MediaRecorder.isTypeSupported(candidate)
          : false,
      Capacitor.getPlatform(),
    );
    const recorder = new MediaRecorder(stream, {
      ...(mime === '' ? {} : { mimeType: mime }),
      audioBitsPerSecond: 128_000,
    });
    const chunks: Blob[] = [];
    let active = true;
    recorder.ondataavailable = (event) => {
      collectRecorderChunk(
        active ? (recorder as unknown as LibRecorderHandle) : null,
        recorder as unknown as LibRecorderHandle,
        chunks,
        event.data,
      );
    };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () =>
        reject(new Error('MediaRecorder failed while recording'));
    });
    const startedAtMs = Date.now();
    recorder.start(250);

    return {
      stream,
      onLevel: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      stop: async () => {
        try {
          stopRecorder(recorder as unknown as LibRecorderHandle);
          await stopped;
        } finally {
          // Tracks/AudioContext must be released even when the recorder
          // errors mid-stop; the rejection then propagates to the hook.
          active = false;
          teardown();
        }
        return {
          blob: new Blob(chunks, { type: recorder.mimeType || mime }),
          mimeType: recorder.mimeType || mime,
          durationMs: recordedDurationMs(startedAtMs, Date.now()),
        };
      },
      cancel: () => {
        active = false;
        void stopped.catch(() => undefined);
        stopRecorder(recorder as unknown as LibRecorderHandle);
        teardown();
      },
    };
  } catch (error) {
    teardown();
    throw error;
  }
}
