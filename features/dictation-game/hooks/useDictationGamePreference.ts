/**
 * Tây Du Ký game preference (v1.32, issue #120): persisted globally in
 * `Index.settings.dictationGame`, on by default, with the same
 * click-wins-over-slow-read rule as the other preferences. Shared by the side
 * panel dialog and the toolbar popup.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { DEFAULT_SETTINGS, getRiffStorage } from '@/lib/storage';

export function useDictationGamePreference(): {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
} {
  const [enabled, setEnabledState] = useState(DEFAULT_SETTINGS.dictationGame);
  /** A user click wins over the slower mount-time index read. */
  const pickedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (cancelled || pickedRef.current) {
          return;
        }
        setEnabledState(index.settings.dictationGame);
      } catch {
        // Storage unavailable: keep the game on for this panel session.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    pickedRef.current = true;
    setEnabledState(next);

    void (async () => {
      try {
        await getRiffStorage().updateSettings({ dictationGame: next });
      } catch {
        // The in-memory toggle still works for this panel session.
      }
    })();
  }, []);

  return { enabled, setEnabled };
}
