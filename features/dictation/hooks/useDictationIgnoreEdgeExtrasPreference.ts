/**
 * Nghe chép edge-extras preference (v1.32): persisted globally in
 * `Settings.dictationIgnoreEdgeExtras`, on by default, with the same
 * click-wins-over-slow-read rule as the other preferences. Shared by the side
 * panel dialog and the toolbar popup.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { DEFAULT_SETTINGS, getRiffStorage } from '@/lib/storage';

export function useDictationIgnoreEdgeExtrasPreference(): {
  ignoreEdgeExtras: boolean;
  setIgnoreEdgeExtras: (value: boolean) => void;
} {
  const [ignoreEdgeExtras, setIgnoreEdgeExtrasState] = useState(
    DEFAULT_SETTINGS.dictationIgnoreEdgeExtras,
  );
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
        setIgnoreEdgeExtrasState(index.settings.dictationIgnoreEdgeExtras);
      } catch {
        // Storage unavailable: keep the tolerant default for this session.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const setIgnoreEdgeExtras = useCallback((next: boolean) => {
    pickedRef.current = true;
    setIgnoreEdgeExtrasState(next);

    void (async () => {
      try {
        await getRiffStorage().updateSettings({
          dictationIgnoreEdgeExtras: next,
        });
      } catch {
        // The in-memory toggle still works for this panel session.
      }
    })();
  }, []);

  return { ignoreEdgeExtras, setIgnoreEdgeExtras };
}
