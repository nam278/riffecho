/**
 * Key presence + save/clear for an online external-subtitle source (#285).
 *
 * The keys live in `chrome.storage.local` under `subdl:key` /
 * `opensubtitles:key` (never synced, never returned to a content script or
 * logged). Settings reads presence directly and re-reads when another window
 * changes the key.
 */

import { useCallback, useEffect, useState } from 'react';

import type { ExternalSubtitleKeyProvider } from '@/lib/external-subtitle-providers';
import { externalSubtitleKey, getRiffStorage } from '@/lib/storage';

export type ExternalSubtitleSourceKeyController = {
  configured: boolean;
  readFailed: boolean;
  save: (key: string) => Promise<void>;
  clear: () => Promise<void>;
};

export function useExternalSubtitleSourceKey(
  provider: ExternalSubtitleKeyProvider,
  enabled = true,
): ExternalSubtitleSourceKeyController {
  const [state, setState] = useState({
    configured: false,
    readFailed: false,
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    setState((current) => ({ ...current, readFailed: false }));

    const read = async () => {
      let next: { configured: boolean; readFailed: boolean };
      try {
        const key = await getRiffStorage().getExternalSubtitleKey(provider);
        next = { configured: key !== null, readFailed: false };
      } catch {
        next = { configured: false, readFailed: true };
      }
      if (!cancelled) {
        setState(next);
      }
    };
    void read();

    const events =
      typeof chrome === 'undefined' ? undefined : chrome.storage?.onChanged;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'local' && externalSubtitleKey(provider) in changes) {
        void read();
      }
    };
    events?.addListener(listener);
    return () => {
      cancelled = true;
      events?.removeListener(listener);
    };
  }, [enabled, provider]);

  const save = useCallback(
    async (key: string) => {
      const value = key.trim();
      if (value.length === 0) {
        return;
      }
      await getRiffStorage().setExternalSubtitleKey(provider, value);
      setState({ configured: true, readFailed: false });
    },
    [provider],
  );

  const clear = useCallback(async () => {
    await getRiffStorage().setExternalSubtitleKey(provider, null);
    setState({ configured: false, readFailed: false });
  }, [provider]);

  return { ...state, save, clear };
}
