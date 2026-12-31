/**
 * Mobile lookup pronunciation (#183, mobile spec §8.7): the speaker
 * asks for Gemini TTS only when the learner pressed it and the global
 * toggle + Gemini key allow it; every other outcome falls back to the
 * OS voice. Port of the extension's background `lookup-tts.ts` + card
 * `SpeakButton` orchestration, with transports injected so the fallback
 * matrix is unit-testable without audio hardware. Nothing is persisted;
 * lookup never waits on TTS. The TTS engine is the Gemini preset itself,
 * independent of the AI-tab provider (#232, mirroring Máy nghe Ưu tiên AI).
 */
import {
  GEMINI_PROVIDER,
  resolveGeminiTtsModel,
  synthesizeGeminiSpeech,
  type AiFetch,
} from '@riff/lib/ai';
import { resolveKittenTtsVoice } from '@riff/lib/kitten-tts/core';
import type { KittenTtsLocalTts } from '@riff/lib/kitten-tts/messages';
import {
  MAX_LOOKUP_LENGTH,
  type LookupTtsFailureReason,
  type LookupTtsResponse,
} from '@riff/lib/lookup';
import type { RiffStorage, Settings } from '@riff/lib/storage';

import { lookupTtsFallbackHint } from '@/state/lookup-copy';

export const LOOKUP_TTS_TIMEOUT_MS = 15_000;

export type LookupTtsSettingsSnapshot = Pick<
  Settings,
  'aiTtsEnabled' | 'aiTtsVoice' | 'aiTtsModel' | 'kittenTtsVoice'
>;

export type LookupTtsDeps = {
  storage: Pick<RiffStorage, 'getAiKey'>;
  settings: LookupTtsSettingsSnapshot;
  fetchImpl: AiFetch;
  timeoutMs?: number;
  /**
   * Per-surface cap on the text sent to Gemini. Defaults to the
   * shared lookup cap (`MAX_LOOKUP_LENGTH`, 500) so lookup behavior
   * is unchanged; the article paragraph path (#223) passes its
   * 1000-char capture cap so the AI voice reads the full captured
   * paragraph instead of the first 500 chars.
   */
  maxLength?: number;
  /** On-device Kitten voice after Gemini is off/fails; tests inject a fake. */
  localTts?: KittenTtsLocalTts;
};

/**
 * Gemini native TTS for one looked-up text, gated exactly like the
 * extension background: toggle off → `disabled`, missing key →
 * `not-configured`, any transport or provider failure → `failed`.
 * Callers fall back to the OS voice.
 */
export async function synthesizeMobileLookupTts(
  rawText: string,
  deps: LookupTtsDeps,
): Promise<LookupTtsResponse> {
  const maxLength = deps.maxLength ?? MAX_LOOKUP_LENGTH;
  const text = rawText.trim().slice(0, Math.max(0, Math.floor(maxLength)));
  if (text.length === 0) {
    return { ok: false, reason: 'failed' };
  }
  const { settings } = deps;
  let aiFailure: LookupTtsFailureReason | null = null;

  if (settings.aiTtsEnabled) {
    // Fixed Gemini engine (#232): never depends on the AI-tab provider.
    const provider = GEMINI_PROVIDER;
    let apiKey: string | null = null;
    try {
      apiKey = await deps.storage.getAiKey(provider.id);
    } catch {
      aiFailure = 'failed';
    }
    if (aiFailure === null && provider.requiresKey && apiKey === null) {
      aiFailure = 'not-configured';
    }
    if (aiFailure === null) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        deps.timeoutMs ?? LOOKUP_TTS_TIMEOUT_MS,
      );
      try {
        const audio = await synthesizeGeminiSpeech(
          provider,
          {
            apiKey: apiKey ?? '',
            text,
            voice: settings.aiTtsVoice,
            model: resolveGeminiTtsModel(settings.aiTtsModel),
            signal: controller.signal,
          },
          deps.fetchImpl,
        );
        return {
          ok: true,
          audioBase64: audio.audioBase64,
          mimeType: audio.mimeType,
        };
      } catch {
        aiFailure = 'failed';
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  if (deps.localTts !== undefined) {
    const local = await deps.localTts
      .synthesize(text, {
        voice: resolveKittenTtsVoice(settings.kittenTtsVoice),
      })
      .catch(
      (): Awaited<ReturnType<KittenTtsLocalTts['synthesize']>> => ({
        ok: false,
        reason: 'failed',
      }),
    );
    if (local.ok) {
      const hint =
        aiFailure === null ? null : lookupTtsFallbackHint(aiFailure);
      return hint === null
        ? {
            ok: true,
            audioBase64: local.audioBase64,
            mimeType: local.mimeType,
            engine: 'kitten',
          }
        : {
            ok: true,
            audioBase64: local.audioBase64,
            mimeType: local.mimeType,
            engine: 'kitten',
            hint,
          };
    }
    if (local.reason === 'failed') {
      return { ok: false, reason: 'local-failed' };
    }
  }

  return { ok: false, reason: aiFailure ?? 'disabled' };
}

export type LookupSpeakDeps = {
  /** Gemini request; resolves (never rejects) with a fallback reason. */
  requestTts: (text: string) => Promise<LookupTtsResponse>;
  /** Gesture-unlocked AudioContext, or null when Web Audio is absent. */
  unlockAudio: () => AudioContext | null;
  /** Decode + start Gemini audio; throws when playback fails. */
  playGemini: (context: AudioContext, audioBase64: string) => Promise<unknown>;
  /** OS voice; throws when the platform refuses. */
  speakOnDevice: (text: string) => Promise<void>;
  /** True when this play was superseded (sheet closed / new press). */
  isStale: () => boolean;
  /** Keep the started Gemini source so the sheet can stop it. */
  onGeminiSource?: (source: unknown) => void;
};

export type LookupSpeakOutcome = {
  via: 'gemini' | 'kitten' | 'device' | 'failed';
  /** Short note shown after a fallback; null for the quiet states. */
  hint: string | null;
};

/**
 * One speaker press: Gemini first when allowed, OS voice on any
 * fallback reason or playback failure. A decode failure after a
 * successful Gemini response still falls back, labelled `failed`.
 */
export async function playLookupPronunciation(
  text: string,
  deps: LookupSpeakDeps,
): Promise<LookupSpeakOutcome> {
  const response = await deps.requestTts(text);
  if (deps.isStale()) {
    return { via: 'failed', hint: null };
  }

  if (response.ok) {
    const context = deps.unlockAudio();
    if (context !== null) {
      try {
        const source = await deps.playGemini(context, response.audioBase64);
        if (deps.isStale()) {
          // Superseded while decoding: the started source must not
          // keep sounding (extension SpeakButton parity).
          stopPlaybackSource(source);
          return { via: 'failed', hint: null };
        }
        deps.onGeminiSource?.(source);
        return {
          via: response.engine === 'kitten' ? 'kitten' : 'gemini',
          hint: response.hint ?? null,
        };
      } catch {
        // Decode/playback failed; fall through to the OS voice.
      }
    }
    return speakOnDeviceFallback(
      text,
      deps,
      response.engine === 'kitten' ? 'local-failed' : 'failed',
    );
  }

  return speakOnDeviceFallback(text, deps, response.reason);
}

/**
 * Stop a started Gemini playback source, tolerating already-ended
 * sources. Exported for the article paragraph speaker (#223), which
 * stops the same sources through the same guard instead of copying it.
 */
export function stopPlaybackSource(source: unknown): void {
  if (
    source !== null &&
    typeof source === 'object' &&
    'stop' in source &&
    typeof (source as { stop: unknown }).stop === 'function'
  ) {
    try {
      (source as { stop: () => void }).stop();
    } catch {
      // Already ended.
    }
  }
}

async function speakOnDeviceFallback(
  text: string,
  deps: LookupSpeakDeps,
  reason: LookupTtsFailureReason,
): Promise<LookupSpeakOutcome> {
  if (deps.isStale()) {
    return { via: 'failed', hint: null };
  }
  const hint = lookupTtsFallbackHint(reason);
  try {
    await deps.speakOnDevice(text);
    return { via: 'device', hint };
  } catch {
    return { via: 'failed', hint };
  }
}
