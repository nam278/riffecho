/**
 * Selected live engine preference for UI gates (v1.30, v1.33).
 *
 * Luyện live transcription follows the persisted engine switch
 * (`aiLivePreferAi`): device (default) needs Chrome's on-device Web Speech,
 * Gemini is the explicit opt-in and always the Gemini preset — never a
 * provider id and never the legacy `aiLiveProvider` pin. This stays separate
 * from `useAiConfig`: entering Luyện must not fetch an OpenCode catalog just
 * to learn that live text is unavailable.
 */

import { useEffect, useState } from 'react';

import {
  GEMINI_PROVIDER,
  providerSupportsLiveTranscription,
} from '@/lib/ai';
import { getRiffStorage, INDEX_KEY } from '@/lib/storage';

export type AiProviderPreference = {
  /** False until the first stored settings read settles. */
  ready: boolean;
  /** The Gemini opt-in is available; the device engine has its own gate. */
  supportsLiveTranscription: boolean;
  /** v1.33: true opts into Gemini; false uses Chrome on-device. */
  preferAi: boolean;
};

/** Stored engine switch; a missing value follows the v1.33 migration rule. */
export function preferAiFromIndexValue(value: unknown): boolean {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const settings = (value as { settings?: unknown }).settings;
  if (settings === null || typeof settings !== 'object') {
    return false;
  }
  const preferAi = (settings as { aiLivePreferAi?: unknown }).aiLivePreferAi;
  if (typeof preferAi === 'boolean') {
    return preferAi;
  }
  // Raw writes bypass the index schema; keep the pinned-Gemini rule here too.
  return (settings as { aiLiveProvider?: unknown }).aiLiveProvider === 'gemini';
}

type IndexChange = { newValue?: unknown };

/**
 * Next engine preference for one `riff-storage` change, or null when an
 * unrelated key changed. Every other storage write (`ai:key:*`,
 * `game:dictation`, `progress:*`…) must not reset the engine switch.
 */
export function aiPreferenceFromIndexChange(
  change: IndexChange | undefined,
): { preferAi: boolean } | null {
  if (change === undefined) {
    return null;
  }
  return { preferAi: preferAiFromIndexValue(change.newValue) };
}

export function useAiProviderPreference(): AiProviderPreference {
  const [preferAi, setPreferAi] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void getRiffStorage()
      .getIndex()
      .then((index) => {
        if (!cancelled) {
          setPreferAi(index.settings.aiLivePreferAi);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReady(true);
        }
      });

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
      const next = aiPreferenceFromIndexChange(changes[INDEX_KEY]);
      if (next === null) {
        // An unrelated storage write must never reset the engine switch.
        return;
      }
      setPreferAi(next.preferAi);
    };
    chrome.storage.onChanged.addListener(listener);

    return () => {
      cancelled = true;
      chrome.storage.onChanged.removeListener(listener);
    };
  }, []);

  return {
    ready,
    supportsLiveTranscription: providerSupportsLiveTranscription(
      GEMINI_PROVIDER,
    ),
    preferAi,
  };
}
