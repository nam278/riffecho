/**
 * Per-paragraph loa speaker (#223, mobile spec §6.10): toggle/stop
 * arbitration for the injected paragraph **Nghe** chips, routed
 * through the exact lookup speak path — `playLookupPronunciation`
 * (`state/lookup-tts`) over `synthesizeMobileLookupTts` (Gemini TTS
 * only when `aiTtsEnabled` + provider capability + stored key allow
 * it, with the shared voice/model settings) and the on-device voice
 * on every fallback. Nothing here forks that matrix: AI off means
 * the Gemini request short-circuits to `disabled` before any key
 * read or network call, and any AI failure falls back to the OS
 * voice, exactly like the lookup speaker.
 *
 * Semantics (host-owned; the injected chip only posts taps):
 * - Tap a paragraph's loa → speak exactly the text captured at
 *   install for that paragraph.
 * - Tap the same paragraph again → stop.
 * - Tap another paragraph → stop the previous, speak the new one.
 * - `stop()` (article leave/unmount, pageLoaded/urlChanged epoch
 *   bumps in the host) stops whatever is sounding and invalidates
 *   any in-flight request so late audio never starts.
 * - Natural end idles the chip: Gemini via the started source's
 *   `onended`, device voice via the platform utterance end/error
 *   listener matched on utterance id.
 *
 * The paragraph text is spoken from memory only — no audio or
 * transcript is persisted anywhere. Transports are injected (the
 * host binds the real platform adapters), so the toggle/end matrix
 * is unit-testable without audio hardware.
 */
import type { LookupTtsResponse } from '@riff/lib/lookup';

import type { ParagraphSpeakState } from '@/state/article-inject';
import { playLookupPronunciation } from '@/state/lookup-tts';

export type ArticleParagraphSpeakerDeps = {
  /** Gemini request; resolves (never rejects) with a fallback reason. */
  requestTts: (text: string) => Promise<LookupTtsResponse>;
  /** Gesture-unlocked AudioContext, or null when Web Audio is absent. */
  unlockAudio: () => AudioContext | null;
  /** Decode + start Gemini audio; throws when playback fails. */
  playGemini: (context: AudioContext, audioBase64: string) => Promise<unknown>;
  /**
   * OS voice; throws when the platform refuses. May resolve with the
   * utterance id so natural end can be matched to this paragraph —
   * resolving void is accepted (any end event then applies).
   */
  speakOnDevice: (text: string) => Promise<string | void>;
  /** Cancel queued/current on-device speech. Never throws. */
  stopOnDevice: () => void;
  /**
   * Subscribe to on-device utterance end/error events; the callback
   * receives the utterance id when the platform reports one. Returns
   * an unsubscribe function. Optional: without it, device speech
   * idles only via toggle/stop.
   */
  onDeviceSpeechEnd?: (
    listener: (utteranceId?: string) => void,
  ) => () => void;
  /** Chip state push (host evaluates it into the article page). */
  onStateChange: (index: number | null, state: ParagraphSpeakState) => void;
};

export type ArticleParagraphSpeaker = {
  /** Tap on paragraph `index`'s loa chip with its captured text. */
  toggle: (index: number, text: string) => Promise<void>;
  /** Stop current speech and invalidate any in-flight request. */
  stop: () => void;
  /** Stop speech and release the device end listener (unmount). */
  dispose: () => void;
  /** Paragraph currently loading/playing, or null when idle. */
  activeIndex: () => number | null;
};

type ActiveSpeech = {
  index: number;
  generation: number;
  source: unknown;
  utteranceId: string | null;
  viaDevice: boolean;
};

function stopSource(source: unknown): void {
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

export function createArticleParagraphSpeaker(
  deps: ArticleParagraphSpeakerDeps,
): ArticleParagraphSpeaker {
  let generation = 0;
  let active: ActiveSpeech | null = null;

  const finish = (gen: number): void => {
    if (active === null || active.generation !== gen) return;
    const { index } = active;
    active = null;
    deps.onStateChange(index, 'idle');
  };

  // Lazily subscribed on first toggle (and re-subscribed after a
  // dispose): the host creates the speaker during render and
  // disposes it in the mount-effect cleanup, which React
  // StrictMode replays in dev — a constructor-time subscription
  // would be gone for the remounted screen's lifetime.
  let unsubscribeEnd: (() => void) | null = null;
  const ensureEndListener = (): void => {
    if (unsubscribeEnd !== null || deps.onDeviceSpeechEnd === undefined) {
      return;
    }
    unsubscribeEnd = deps.onDeviceSpeechEnd((utteranceId) => {
      if (active === null || !active.viaDevice) return;
      if (
        utteranceId !== undefined &&
        active.utteranceId !== null &&
        utteranceId !== active.utteranceId
      ) {
        return;
      }
      finish(active.generation);
    });
  };

  const stopActive = (): void => {
    const previous = active;
    generation += 1;
    active = null;
    if (previous === null) return;
    stopSource(previous.source);
    if (previous.viaDevice) {
      deps.stopOnDevice();
    }
    deps.onStateChange(previous.index, 'idle');
  };

  const toggle = async (index: number, text: string): Promise<void> => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    if (active !== null && active.index === index) {
      stopActive();
      return;
    }
    stopActive();

    const gen = ++generation;
    const current: ActiveSpeech = {
      index,
      generation: gen,
      source: null,
      utteranceId: null,
      viaDevice: false,
    };
    active = current;
    ensureEndListener();
    deps.onStateChange(index, 'loading');
    // Unlock Web Audio synchronously inside the tap's call chain,
    // mirroring the lookup speaker press.
    deps.unlockAudio();

    const outcome = await playLookupPronunciation(trimmed, {
      requestTts: deps.requestTts,
      unlockAudio: deps.unlockAudio,
      playGemini: deps.playGemini,
      speakOnDevice: async (value) => {
        current.viaDevice = true;
        const id = await deps.speakOnDevice(value);
        if (typeof id === 'string') {
          current.utteranceId = id;
        }
      },
      isStale: () => active === null || active.generation !== gen,
      onGeminiSource: (source) => {
        current.source = source;
        if (source !== null && typeof source === 'object') {
          try {
            (source as { onended: (() => void) | null }).onended = () => {
              finish(gen);
            };
          } catch {
            // Read-only fake source: natural end simply does not
            // arrive; toggle/stop still idle the chip.
          }
        }
      },
    });

    if (active === null || active.generation !== gen) return;
    if (outcome.via === 'failed') {
      finish(gen);
      return;
    }
    deps.onStateChange(index, 'playing');
  };

  return {
    toggle,
    stop: stopActive,
    dispose: () => {
      stopActive();
      unsubscribeEnd?.();
      unsubscribeEnd = null;
    },
    activeIndex: () => (active === null ? null : active.index),
  };
}
