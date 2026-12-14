/**
 * Nghe & Nói tab AI-side preference (v1.33, ticket #131).
 *
 * The live engine is `preferAi ? 'gemini' : 'device'`. Gemini is an explicit
 * opt-in, so the key state reads the Gemini preset's key regardless of the
 * main chat provider and the legacy `aiLiveProvider` pin. This hook loads
 * only the fields the Nghe & Nói tab needs; it never fetches a model catalog or
 * usage, so the popup and the side panel both stay network-free until the
 * learner actually uses AI.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { GEMINI_PROVIDER } from '@/lib/ai';
import {
  resolveLiveTranscriptionModel,
  type LiveTranscribeModelId,
} from '@/lib/live-transcribe';
import {
  aiKey,
  getRiffStorage,
  INDEX_KEY,
  type Settings,
} from '@/lib/storage';

import { aiPreferenceFromIndexChange } from './useAiProviderPreference';

export type SpeakingSettingsController = {
  preferAi: boolean;
  setPreferAi: (enabled: boolean) => void;
  /** Stored live model, resolved to a documented Gemini Live model. */
  liveModelId: LiveTranscribeModelId;
  chooseLiveModel: (modelId: string) => void;
  geminiKeyConfigured: boolean;
  geminiKeyReadFailed: boolean;
};

function persist(patch: Partial<Settings>): void {
  void (async () => {
    try {
      await getRiffStorage().updateSettings(patch);
    } catch {
      // The in-memory setting still works for this surface session.
    }
  })();
}

export function useSpeakingSettings(): SpeakingSettingsController {
  const [preferAi, setPreferAiState] = useState(false);
  const [liveModelId, setLiveModelId] = useState<LiveTranscribeModelId>(
    resolveLiveTranscriptionModel(undefined),
  );
  const [geminiKeyConfigured, setGeminiKeyConfigured] = useState(false);
  const [geminiKeyReadFailed, setGeminiKeyReadFailed] = useState(false);
  const pickedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const storage = getRiffStorage();

    void (async () => {
      try {
        const index = await storage.getIndex();
        if (!cancelled && !pickedRef.current) {
          setPreferAiState(index.settings.aiLivePreferAi);
          setLiveModelId(
            resolveLiveTranscriptionModel(index.settings.aiLiveModel),
          );
        }
      } catch {
        // Keep the device default when storage cannot be read.
      }

      try {
        const key = await storage.getAiKey(GEMINI_PROVIDER.id);
        if (!cancelled) {
          setGeminiKeyConfigured(key !== null);
          setGeminiKeyReadFailed(false);
        }
      } catch {
        if (!cancelled) {
          setGeminiKeyConfigured(false);
          setGeminiKeyReadFailed(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // The AI tab can save/remove the Gemini key while the dialog stays open;
  // reflect that immediately instead of keeping a stale "no key" row.
  useEffect(() => {
    if (
      typeof chrome === 'undefined' ||
      chrome.storage?.onChanged === undefined
    ) {
      return;
    }

    const keyName = aiKey(GEMINI_PROVIDER.id);
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') {
        return;
      }

      const indexChange = changes[INDEX_KEY];
      if (indexChange !== undefined) {
        const next = aiPreferenceFromIndexChange(indexChange);
        if (next !== null) {
          setPreferAiState(next.preferAi);
        }
      }

      const keyChange = changes[keyName];
      if (keyChange !== undefined) {
        const value = keyChange.newValue;
        setGeminiKeyConfigured(
          typeof value === 'string' && value.trim().length > 0,
        );
        setGeminiKeyReadFailed(false);
      }
    };
    chrome.storage.onChanged.addListener(listener);

    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  const setPreferAi = useCallback((enabled: boolean) => {
    pickedRef.current = true;
    setPreferAiState(enabled);
    persist({ aiLivePreferAi: enabled });
  }, []);

  const chooseLiveModel = useCallback((modelId: string) => {
    pickedRef.current = true;
    const next = resolveLiveTranscriptionModel(modelId);
    setLiveModelId(next);
    persist({ aiLiveModel: next });
  }, []);

  return {
    preferAi,
    setPreferAi,
    liveModelId,
    chooseLiveModel,
    geminiKeyConfigured,
    geminiKeyReadFailed,
  };
}
