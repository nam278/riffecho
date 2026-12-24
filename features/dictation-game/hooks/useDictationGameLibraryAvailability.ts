/**
 * Settings-row availability for Tàng Kinh Các (v1.32, issue #123).
 *
 * The row appears only when the stored profile already holds at least one
 * opened page or ngộ line, so a fresh profile is not offered an empty library.
 * The read is read-only and repeats when the settings surface re-opens; the
 * game hook is never required, so the row also works while the game is off.
 */

import { useEffect, useState } from 'react';

import type { DictationGameProfile } from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

import {
  dictationGameLibraryHasContent,
  dictationGameLibrarySummary,
} from '@/lib/dictation-game/library';

export type DictationGameLibraryAvailability = {
  available: boolean;
  /** "x/N trang · y/M ngộ" over every shipped volume, for the settings row. */
  summary: string;
};

const EMPTY_SUMMARY = dictationGameLibrarySummary([], []);

export function useDictationGameLibraryAvailability(
  active: boolean,
): DictationGameLibraryAvailability {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);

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
  }, [active]);

  if (profile === null) {
    return { available: false, summary: EMPTY_SUMMARY };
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
  };
}
