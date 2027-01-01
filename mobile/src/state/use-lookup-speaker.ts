/**
 * One lookup pronunciation speaker shared by the mobile Tra từ and Giải
 * thích sheets (#183, mobile spec §8.7). Runs the exact shared matrix
 * (`synthesizeMobileLookupTts` → `playLookupPronunciation`: Gemini when
 * enabled+key → downloaded Kitten → OS voice) and tracks three UI states:
 * idle, loading while the voice is prepared, and playing until the started
 * audio or OS utterance ends. The sheets use the state for a spinner and a
 * gentle playing pulse instead of a button that looks idle the whole time.
 *
 * Nothing is persisted; stop() invalidates any in-flight request so late
 * audio can never start after a new lookup, sheet close or unmount.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { RiffStorage } from '@riff/lib/storage';

import { mobileLocalTts } from '@/platform/kitten-tts';
import { nativeFetch } from '@/platform/native-http';
import {
  speakOnDevice,
  stopOnDeviceSpeech,
} from '@/platform/speech-synthesis';
import { playBase64Audio, unlockAudioContext } from '@/platform/tts-playback';
import {
  playLookupPronunciation,
  stopPlaybackSource,
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';

export type LookupSpeakerState = 'idle' | 'loading' | 'playing';

type LookupSpeakerOptions = {
  storage: Pick<RiffStorage, 'getAiKey'>;
  settings: LookupTtsSettingsSnapshot;
  /** Per-surface cap (lookup keeps the default 500; reader text passes 1,000). */
  maxLength?: number;
};

export function useLookupSpeaker({
  storage,
  settings,
  maxLength,
}: LookupSpeakerOptions) {
  const [state, setState] = useState<LookupSpeakerState>('idle');
  const [hint, setHint] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const generationRef = useRef(0);
  const sourceRef = useRef<unknown>(null);
  const mountedRef = useRef(true);
  const storageRef = useRef(storage);
  const settingsRef = useRef(settings);
  const maxLengthRef = useRef(maxLength);
  storageRef.current = storage;
  settingsRef.current = settings;
  maxLengthRef.current = maxLength;

  const stopPlayback = useCallback(() => {
    stopPlaybackSource(sourceRef.current);
    sourceRef.current = null;
    stopOnDeviceSpeech();
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    stopPlayback();
    if (mountedRef.current) setState('idle');
  }, [stopPlayback]);

  const reset = useCallback(() => {
    stop();
    if (mountedRef.current) {
      setHint(null);
      setFailed(false);
    }
  }, [stop]);

  const speak = useCallback((text: string) => {
    const generation = ++generationRef.current;
    stopPlaybackSource(sourceRef.current);
    sourceRef.current = null;
    stopOnDeviceSpeech();
    setFailed(false);
    setHint(null);
    setState('loading');
    // Unlock Web Audio synchronously inside the press gesture.
    unlockAudioContext();
    void (async () => {
      let ended = false;
      const finish = () => {
        if (generation !== generationRef.current) return;
        ended = true;
        if (mountedRef.current) setState('idle');
      };
      const outcome = await playLookupPronunciation(text, {
        requestTts: (value) =>
          synthesizeMobileLookupTts(value, {
            storage: storageRef.current,
            settings: settingsRef.current,
            fetchImpl: nativeFetch,
            maxLength: maxLengthRef.current,
            localTts: mobileLocalTts,
          }),
        unlockAudio: unlockAudioContext,
        playGemini: (context, audioBase64) =>
          playBase64Audio(context, audioBase64),
        speakOnDevice: (value) => speakOnDevice(value, finish),
        isStale: () => generation !== generationRef.current,
        onGeminiSource: (source) => {
          sourceRef.current = source;
          if (source !== null && typeof source === 'object') {
            try {
              (source as { onended: (() => void) | null }).onended = finish;
            } catch {
              // Read-only source: toggle/stop still idles the state.
            }
          }
        },
      });
      if (generation !== generationRef.current || !mountedRef.current) return;
      setHint(outcome.hint);
      setFailed(outcome.via === 'failed');
      if (outcome.via === 'failed') {
        setState('idle');
        return;
      }
      if (!ended) setState('playing');
    })();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      stopPlaybackSource(sourceRef.current);
      sourceRef.current = null;
      stopOnDeviceSpeech();
    };
  }, []);

  return { state, hint, failed, speak, stop, reset };
}
