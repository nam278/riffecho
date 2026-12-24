/** Whether one provider has a stored key; shared by the settings sections. */

import { useCallback, useEffect, useState } from 'react';

import { aiKey, getRiffStorage } from '@/lib/storage';

type KeyPresenceState = {
  configured: boolean;
  readFailed: boolean;
};

export type KeyPresence = KeyPresenceState & {
  /** False until this provider's key has been read. */
  known: boolean;
  /** Apply a save/delete/usage result without waiting for a new read. */
  update: (patch: Partial<KeyPresenceState>) => void;
};

/**
 * Read one provider's key presence, and again when another section or window
 * changes it. `enabled` is false before settings load; the last known value is
 * kept while disabled. A failed read is never presented as a configured key, so
 * the UI cannot claim a key exists when storage could not be read.
 */
export function useAiKeyPresence(
  providerId: string,
  enabled: boolean,
): KeyPresence {
  const [state, setState] = useState<KeyPresenceState>({
    configured: false,
    readFailed: false,
  });
  const [readFor, setReadFor] = useState<string | null>(null);

  const update = useCallback((patch: Partial<KeyPresenceState>) => {
    setState((current) => ({ ...current, ...patch }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    update({ readFailed: false });

    const read = async () => {
      let next: KeyPresenceState;
      try {
        const key = await getRiffStorage().getAiKey(providerId);
        next = { configured: key !== null, readFailed: false };
      } catch {
        next = { configured: false, readFailed: true };
      }
      if (!cancelled) {
        update(next);
        setReadFor(providerId);
      }
    };
    void read();

    const events =
      typeof chrome === 'undefined' ? undefined : chrome.storage?.onChanged;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ) => {
      if (area === 'local' && aiKey(providerId) in changes) void read();
    };
    events?.addListener(listener);

    return () => {
      cancelled = true;
      events?.removeListener(listener);
    };
  }, [enabled, providerId, update]);

  return { ...state, known: readFor === providerId, update };
}
