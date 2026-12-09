/**
 * Selected live AI provider capability and engine preference for UI gates
 * (v1.30, v1.33).
 *
 * Luyện live transcription follows the persisted engine switch
 * (`aiLivePreferAi`): device (default) needs Chrome's on-device Web Speech,
 * Gemini needs the provider capability, never a provider id. This stays
 * separate from `useAiConfig`: entering Luyện must not fetch an OpenCode
 * catalog just to learn that live text is unavailable.
 */

import { useEffect, useState } from 'react';

import {
  DEFAULT_AI_PROVIDER,
  providerSupportsLiveTranscription,
  type AiProvider,
} from '@/lib/ai';
import { resolveLiveTranscriptionProvider } from '@/lib/live-transcribe';
import { getRiffStorage, INDEX_KEY } from '@/lib/storage';

export type AiProviderPreference = {
  /** False until the first stored settings read settles. */
  ready: boolean;
  /** The selected provider can stream microphone audio for live text. */
  supportsLiveTranscription: boolean;
  /** v1.33: true opts into Gemini; false uses Chrome on-device. */
  preferAi: boolean;
};

function liveProviderFromIndexValue(value: unknown): AiProvider | null {
  if (value === null || typeof value !== 'object') {
    return null;
  }
  const settings = (value as { settings?: unknown }).settings;
  if (settings === null || typeof settings !== 'object') {
    return null;
  }
  const aiProvider = (settings as { aiProvider?: unknown }).aiProvider;
  if (typeof aiProvider !== 'string' || aiProvider.length === 0) {
    return null;
  }
  const manual = (settings as { aiManualBaseUrl?: unknown }).aiManualBaseUrl;
  const aiManualBaseUrl = typeof manual === 'string' ? manual : undefined;
  const live = (settings as { aiLiveProvider?: unknown }).aiLiveProvider;
  return resolveLiveTranscriptionProvider({
    aiProvider,
    aiManualBaseUrl,
    aiLiveProvider: typeof live === 'string' ? live : undefined,
  });
}

/** Stored engine switch; a missing value follows the v1.33 migration rule. */
function preferAiFromIndexValue(value: unknown): boolean {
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
 * Next provider/engine preference for one `riff-storage` change, or null when
 * an unrelated key changed. Every other storage write (`ai:key:*`,
 * `game:dictation`, `progress:*`…) must not reset the engine switch.
 */
export function aiPreferenceFromIndexChange(
  change: IndexChange | undefined,
): { provider: AiProvider | null; preferAi: boolean } | null {
  if (change === undefined) {
    return null;
  }
  return {
    provider: liveProviderFromIndexValue(change.newValue),
    preferAi: preferAiFromIndexValue(change.newValue),
  };
}

function defaultLiveProvider(): AiProvider {
  return resolveLiveTranscriptionProvider({
    aiProvider: DEFAULT_AI_PROVIDER.id,
  });
}

export function useAiProviderPreference(): AiProviderPreference {
  const [provider, setProvider] = useState<AiProvider>(defaultLiveProvider);
  const [preferAi, setPreferAi] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void getRiffStorage()
      .getIndex()
      .then((index) => {
        if (!cancelled) {
          setProvider(
            liveProviderFromIndexValue(index) ?? defaultLiveProvider(),
          );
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
      if (next.provider !== null) {
        setProvider(next.provider);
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
    supportsLiveTranscription: providerSupportsLiveTranscription(provider),
    preferAi,
  };
}
