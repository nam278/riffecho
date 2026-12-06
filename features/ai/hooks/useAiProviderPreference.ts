/**
 * Selected AI provider capabilities for UI gates (v1.30).
 *
 * Luyện live transcription and lookup pronunciation need provider
 * capabilities, never a provider id. This stays separate from `useAiConfig`:
 * entering Luyện must not fetch an OpenCode catalog just to learn that live
 * text is unavailable.
 */

import { useEffect, useState } from 'react';

import {
  DEFAULT_AI_PROVIDER,
  providerSupportsLiveTranscription,
  providerSupportsTts,
  resolveAiProvider,
  type AiProvider,
} from '@/lib/ai';
import { getRiffStorage, INDEX_KEY } from '@/lib/storage';

export type AiProviderPreference = {
  /** False until the first stored settings read settles. */
  ready: boolean;
  providerId: string;
  /** The selected provider can stream microphone audio for live text. */
  supportsLiveTranscription: boolean;
  /** The selected provider has a native TTS transport (#109). */
  supportsTts: boolean;
};

function providerFromIndexValue(value: unknown): AiProvider | null {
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
  return resolveAiProvider({
    aiProvider,
    aiManualBaseUrl: typeof manual === 'string' ? manual : undefined,
  });
}

export function useAiProviderPreference(): AiProviderPreference {
  const [provider, setProvider] = useState<AiProvider>(DEFAULT_AI_PROVIDER);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void getRiffStorage()
      .getIndex()
      .then((index) => {
        if (!cancelled) {
          setProvider(resolveAiProvider(index.settings));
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
      const next = providerFromIndexValue(changes[INDEX_KEY]?.newValue);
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
    providerId: provider.id,
    supportsLiveTranscription: providerSupportsLiveTranscription(provider),
    supportsTts: providerSupportsTts(provider),
  };
}
