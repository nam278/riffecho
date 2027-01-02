/**
 * External subtitle switch (v1.50): persisted globally in `Index.settings`,
 * with the same click-wins-over-slow-read rule as the other preferences.
 *
 * The main Settings page keeps only this recovery toggle so a learner who
 * turns the popover switch off can turn the floating button back on; the
 * rest of the external-subtitle settings live in the popover (#287).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { DEFAULT_SETTINGS, getRiffStorage } from '@/lib/storage';

export function useExternalSubtitlePreference(): {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
} {
  const [enabled, setEnabledState] = useState(
    DEFAULT_SETTINGS.externalSubtitle,
  );
  const pickedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const index = await getRiffStorage().getIndex();
        if (cancelled || pickedRef.current) {
          return;
        }
        setEnabledState(index.settings.externalSubtitle);
      } catch {
        // Storage unavailable: keep the default for this session.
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
        await getRiffStorage().updateSettings({ externalSubtitle: next });
      } catch {
        // The in-memory toggle still works for this panel session.
      }
    })();
  }, []);

  return { enabled, setEnabled };
}
