/**
 * Selected AI provider capabilities for UI gates (v1.30).
 *
 * Luyện live transcription follows the persisted live provider choice
 * (`selected` = the main provider), while lookup pronunciation follows the
 * main provider. Both need capabilities, never a provider id. This stays
 * separate from `useAiConfig`: entering Luyện must not fetch an OpenCode
 * catalog just to learn that live text is unavailable.
 */

import { useEffect, useState } from 'react';

import {
  DEFAULT_AI_PROVIDER,
  providerSupportsLiveTranscription,
  providerSupportsTts,
  resolveAiProvider,
  type AiProvider,
} from '@/lib/ai';
import { resolveLiveTranscriptionProvider } from '@/lib/live-transcribe';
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

type ProviderPreference = {
  main: AiProvider;
  live: AiProvider;
};

function preferenceFromIndexValue(
  value: unknown,
): ProviderPreference | null {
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
  return {
    main: resolveAiProvider({ aiProvider, aiManualBaseUrl }),
    live: resolveLiveTranscriptionProvider({
      aiProvider,
      aiManualBaseUrl,
      aiLiveProvider: typeof live === 'string' ? live : undefined,
    }),
  };
}

function defaultPreference(): ProviderPreference {
  return {
    main: DEFAULT_AI_PROVIDER,
    live: resolveLiveTranscriptionProvider({
      aiProvider: DEFAULT_AI_PROVIDER.id,
    }),
  };
}

export function useAiProviderPreference(): AiProviderPreference {
  const [preference, setPreference] =
    useState<ProviderPreference>(defaultPreference);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    void getRiffStorage()
      .getIndex()
      .then((index) => {
        if (!cancelled) {
          setPreference(preferenceFromIndexValue(index) ?? defaultPreference());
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
      const next = preferenceFromIndexValue(changes[INDEX_KEY]?.newValue);
      if (next !== null) {
        setPreference(next);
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
    providerId: preference.main.id,
    supportsLiveTranscription: providerSupportsLiveTranscription(
      preference.live,
    ),
    supportsTts: providerSupportsTts(preference.main),
  };
}
