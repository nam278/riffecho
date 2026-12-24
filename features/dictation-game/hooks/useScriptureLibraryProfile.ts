/**
 * Read-only game access for Tàng Kinh Các (v1.32, issue #123): the journey and
 * the card tiers.
 *
 * The library is a reader: it opens with the game on or off, never asks
 * `useDictationGame` to load and writes nothing. The profile is re-read each
 * time the surface opens so a page opened in the current session is visible;
 * a failed read clears stale content and shows the error with retry instead of
 * pretending the collection is empty.
 */

import { useCallback, useEffect, useState } from 'react';

import type {
  DictationGamePlay,
  DictationGameProfile,
} from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

export type ScriptureLibraryProfileStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'error';

export type ScriptureLibraryProfileController = {
  status: ScriptureLibraryProfileStatus;
  /** Null while loading, after a failed read, or when nothing is stored yet. */
  profile: DictationGameProfile | null;
  /** Card tiers of the stored game. */
  tiers: DictationGamePlay['tiers'];
  /** Re-run the read after a failure. */
  retry: () => void;
};

const NO_TIERS: DictationGamePlay['tiers'] = {};

export function useScriptureLibraryProfile(
  open: boolean,
): ScriptureLibraryProfileController {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
  const [tiers, setTiers] = useState<DictationGamePlay['tiers']>(NO_TIERS);
  const [status, setStatus] = useState<ScriptureLibraryProfileStatus>('idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    setStatus('loading');

    void (async () => {
      try {
        const stored = await getRiffStorage().getDictationGameState();
        if (cancelled) {
          return;
        }
        setProfile(stored.profile);
        setTiers(stored.play.tiers);
        setStatus('ready');
      } catch {
        if (!cancelled) {
          setProfile(null);
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, attempt]);

  const retry = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return { status, profile, tiers, retry };
}
