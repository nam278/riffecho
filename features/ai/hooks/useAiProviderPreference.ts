/**
 * Selected live AI provider capability for UI gates (v1.30).
 *
 * Luyện live transcription follows the persisted live provider choice
 * (`selected` = the main provider). It needs the capability, never a provider
 * id. This stays separate from `useAiConfig`: entering Luyện must not fetch an
 * OpenCode catalog just to learn that live text is unavailable.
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

function defaultLiveProvider(): AiProvider {
  return resolveLiveTranscriptionProvider({
    aiProvider: DEFAULT_AI_PROVIDER.id,
  });
}

export function useAiProviderPreference(): AiProviderPreference {
  const [provider, setProvider] = useState<AiProvider>(defaultLiveProvider);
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
      const next = liveProviderFromIndexValue(changes[INDEX_KEY]?.newValue);
      if (next !== null) {
        setProvider(next);
      }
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
  };
}
