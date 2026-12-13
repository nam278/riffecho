/**
 * Lookup-pronunciation TTS preference (ticket #226).
 *
 * The TTS controls moved from the AI tab to the Nói tab, so they no longer
 * ride on `useAiSettings` (which would fetch a model catalog just to show
 * them). This hook loads only the fields the group needs — the stored
 * provider (for the capability gate) and `aiTtsEnabled`/`aiTtsVoice`/
 * `aiTtsModel` — resolves unknown voice/model values to the documented
 * defaults, persists through the same storage keys, and follows index
 * writes so switching provider in the AI tab updates the gate while
 * Settings stays open.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEFAULT_AI_PROVIDER_ID,
  DEFAULT_GEMINI_TTS_VOICE,
  GEMINI_TTS_MODEL_ID,
  providerSupportsTts,
  resolveAiProvider,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
} from '@/lib/ai';
import { getRiffStorage, INDEX_KEY, type Settings } from '@/lib/storage';

export type TtsSettingsController = {
  /** True only for a provider with native TTS (Gemini today). */
  supportsTts: boolean;
  /** Lookup pronunciation through the provider's native TTS. */
  ttsEnabled: boolean;
  /** Prebuilt Gemini voice name, resolved to Kore when unknown. */
  ttsVoice: string;
  /** Native TTS model id, resolved to Flash-Lite when unknown. */
  ttsModel: string;
  setTtsEnabled: (enabled: boolean) => void;
  chooseTtsVoice: (voice: string) => void;
  chooseTtsModel: (modelId: string) => void;
};

type TtsSettingsState = {
  supportsTts: boolean;
  ttsEnabled: boolean;
  ttsVoice: string;
  ttsModel: string;
};

function stateFromSettings(settings: {
  aiProvider?: unknown;
  aiManualBaseUrl?: unknown;
  aiTtsEnabled?: unknown;
  aiTtsVoice?: unknown;
  aiTtsModel?: unknown;
}): TtsSettingsState {
  const provider = resolveAiProvider({
    aiProvider:
      typeof settings.aiProvider === 'string'
        ? settings.aiProvider
        : DEFAULT_AI_PROVIDER_ID,
    aiManualBaseUrl:
      typeof settings.aiManualBaseUrl === 'string'
        ? settings.aiManualBaseUrl
        : '',
  });
  return {
    supportsTts: providerSupportsTts(provider),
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

  return {
    supportsTts: state.supportsTts,
    ttsEnabled: state.ttsEnabled,
    ttsVoice: state.ttsVoice,
    ttsModel: state.ttsModel,
    setTtsEnabled,
    chooseTtsVoice,
    chooseTtsModel,
  };
}
