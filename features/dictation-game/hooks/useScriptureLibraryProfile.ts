/**
 * Read-only `game:dictation` access for Tàng Kinh Các (v1.32, issue #123).
 *
 * The library is a reader: it opens with the game on or off, never asks
 * `useDictationGame` to load and writes nothing. The profile is re-read each
 * time the surface opens so a page opened in the current session is visible;
 * a failed read clears stale content and shows the error with retry instead of
 * pretending the collection is empty.
 */

import { useCallback, useEffect, useState } from 'react';

import type { DictationGameProfile } from '@/lib/dictation-game';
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
  /** Re-run the read after a failure. */
  retry: () => void;
};

export function useScriptureLibraryProfile(
  open: boolean,
): ScriptureLibraryProfileController {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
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
        const stored = await getRiffStorage().getDictationGame();
        if (cancelled) {
          return;
        }
        setProfile(stored);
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

  return { status, profile, retry };
}
