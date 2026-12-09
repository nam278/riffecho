/**
 * Settings-row availability for Tàng Kinh Các (v1.32, issue #123).
 *
 * The row appears only when the stored profile already holds at least one
 * opened page or ngộ line, so a fresh profile is not offered an empty library.
 * The read is read-only and repeats when the settings surface re-opens; the
 * game hook is never required, so the row also works while the game is off.
 */

import { useCallback, useEffect, useState } from 'react';

import type { DictationGameProfile } from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

import {
  dictationGameLibraryHasContent,
  dictationGameLibrarySummary,
} from '../library';

export type DictationGameLibraryAvailability = {
  available: boolean;
  /** "x/9 trang · y/81 ngộ" for the settings row. */
  summary: string;
  /** Re-read after an external write, e.g. the demo unlock field. */
  reload: () => void;
};

const EMPTY_SUMMARY = '0/9 trang · 0/81 ngộ';

export function useDictationGameLibraryAvailability(
  active: boolean,
): DictationGameLibraryAvailability {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) {
      return;
    }
    let cancelled = false;

    void (async () => {
      try {
        const stored = await getRiffStorage().getDictationGame();
        if (!cancelled) {
          setProfile(stored);
        }
      } catch {
        // Keep the last known profile; a failed read must not invent content.
        if (!cancelled) {
          setProfile(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [active, attempt]);

  const reload = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  if (profile === null) {
    return { available: false, summary: EMPTY_SUMMARY, reload };
  }

  return {
    available: dictationGameLibraryHasContent(
      profile.journey.scriptures,
      profile.journey.ngos,
    ),
    summary: dictationGameLibrarySummary(
      profile.journey.scriptures,
      profile.journey.ngos,
    ),
    reload,
  };
}
