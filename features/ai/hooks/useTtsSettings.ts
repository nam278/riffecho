/**
 * Lookup-pronunciation TTS preference (ticket #226; #232 independence).
 *
 * The TTS controls moved from the AI tab to the Luyện tập tab, so they no
 * longer ride on `useAiSettings` (which would fetch a model catalog just
 * to show them). The pronunciation engine is fixed Gemini — like the
 * Máy nghe Ưu tiên AI engine, it never depends on the provider selected
 * in the AI tab — so this hook loads only `aiTtsEnabled`/`aiTtsVoice`/
 * `aiTtsModel`, resolves unknown voice/model values to the documented
 * defaults, persists through the same storage keys, and follows index
 * writes for those fields while Settings stays open.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_MODEL_ID,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
} from '@/lib/ai';
import {
  KITTEN_TTS_DEFAULT_VOICE,
  resolveKittenTtsVoice,
} from '@/lib/kitten-tts/core';
import { getRiffStorage, INDEX_KEY, type Settings } from '@/lib/storage';

export type TtsSettingsController = {
  /** Lookup pronunciation through Gemini TTS (fixed engine, #232). */
  ttsEnabled: boolean;
  /** Prebuilt Gemini voice name, resolved to Kore when unknown. */
  ttsVoice: string;
  /** Native TTS model id, resolved to Flash-Lite when unknown. */
  ttsModel: string;
  /** Local Kitten voice, resolved to Eleanor when unknown. */
  kittenVoice: string;
  setTtsEnabled: (enabled: boolean) => void;
  chooseTtsVoice: (voice: string) => void;
  chooseTtsModel: (modelId: string) => void;
  chooseKittenVoice: (voice: string) => void;
};

type TtsSettingsState = {
  ttsEnabled: boolean;
  ttsVoice: string;
  ttsModel: string;
  kittenVoice: string;
};

function stateFromSettings(settings: {
  aiTtsEnabled?: unknown;
  aiTtsVoice?: unknown;
  aiTtsModel?: unknown;
  kittenTtsVoice?: unknown;
}): TtsSettingsState {
  return {
    ttsEnabled: settings.aiTtsEnabled === true,
    ttsVoice: resolveGeminiTtsVoice(
      typeof settings.aiTtsVoice === 'string'
        ? settings.aiTtsVoice
        : DEFAULT_GEMINI_TTS_VOICE,
    ),
    ttsModel: resolveGeminiTtsModel(
      typeof settings.aiTtsModel === 'string'
        ? settings.aiTtsModel
        : GEMINI_TTS_MODEL_ID,
    ),
    kittenVoice: resolveKittenTtsVoice(
      typeof settings.kittenTtsVoice === 'string'
        ? settings.kittenTtsVoice
        : KITTEN_TTS_DEFAULT_VOICE,
    ),
  };
}

/**
 * Next TTS state for one `riff:index` change, or null when the change does
 * not carry a settings object. Every other storage write (`ai:key:*`,
 * `game:dictation`, `progress:*`…) must not reset the TTS controls.
 */
export function ttsSettingsFromIndexChange(change:
  | { newValue?: unknown }
  | undefined): TtsSettingsState | null {
  if (change === undefined) {
    return null;
  }
  const value = change.newValue;
  if (value === null || typeof value !== 'object') {
    return null;
  }
  const settings = (value as { settings?: unknown }).settings;
  if (settings === null || typeof settings !== 'object') {
    return null;
  }
  return stateFromSettings(settings as Parameters<typeof stateFromSettings>[0]);
}

function persist(patch: Partial<Settings>): void {
  void (async () => {
    try {
      await getRiffStorage().updateSettings(patch);
    } catch {
      // The in-memory settings still work for this panel session.
    }
  })();
}

const DEFAULT_STATE: TtsSettingsState = stateFromSettings({});

export function useTtsSettings(): TtsSettingsController {
  const [state, setState] = useState<TtsSettingsState>(DEFAULT_STATE);
  const pickedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (!cancelled && !pickedRef.current) {
          setState(stateFromSettings(index.settings));
        }
      } catch {
        // Storage unavailable: keep the opt-in defaults.
      }
    })();

    if (
      typeof chrome === 'undefined' ||
      chrome.storage?.onChanged === undefined
    ) {
      return () => {
        cancelled = true;
      };
    }

    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') {
        return;
      }
      const next = ttsSettingsFromIndexChange(changes[INDEX_KEY]);
      if (next !== null) {
        setState(next);
      }
    };
    chrome.storage.onChanged.addListener(listener);

    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const setTtsEnabled = useCallback((enabled: boolean) => {
    pickedRef.current = true;
    setState((current) => ({ ...current, ttsEnabled: enabled }));
    persist({ aiTtsEnabled: enabled });
  }, []);

  const chooseTtsVoice = useCallback((voice: string) => {
    pickedRef.current = true;
    const next = resolveGeminiTtsVoice(voice);
    setState((current) => ({ ...current, ttsVoice: next }));
    persist({ aiTtsVoice: next });
  }, []);

  const chooseTtsModel = useCallback((modelId: string) => {
    pickedRef.current = true;
    const next = resolveGeminiTtsModel(modelId);
    setState((current) => ({ ...current, ttsModel: next }));
    persist({ aiTtsModel: next });
  }, []);

  const chooseKittenVoice = useCallback((voice: string) => {
    pickedRef.current = true;
    const next = resolveKittenTtsVoice(voice);
    setState((current) => ({ ...current, kittenVoice: next }));
    persist({ kittenTtsVoice: next });
  }, []);

  return {
    ttsEnabled: state.ttsEnabled,
    ttsVoice: state.ttsVoice,
    ttsModel: state.ttsModel,
    kittenVoice: state.kittenVoice,
    setTtsEnabled,
    chooseTtsVoice,
    chooseTtsModel,
    chooseKittenVoice,
  };
}
