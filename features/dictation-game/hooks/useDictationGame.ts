/**
 * Global Tây Du Ký game profile for the side panel (v1.32, issue #120).
 *
 * The hook owns three pieces of state that must never fight each other:
 *
 * - the stored profile (`game:dictation`) loaded once before any write, so a
 *   slow read can never be clobbered by the default profile;
 * - the panel-session counted set, keyed by video + segment, so retry/restart
 *   never farm XP or tribulations;
 * - a serialized write chain that persists the whole profile after each
 *   counted check, so the last counted check always wins on disk.
 *
 * Checks that arrive while the profile is still loading are buffered and
 * applied in order once the read resolves. The profile is global (not per
 * video); switching videos or closing the panel only unmounts this hook.
 * Turning the game off stops updates and hides the HUD but never deletes the
 * profile. This hook is the only owner of the dedupe set: `useDictation` just
 * reports checks. Thỉnh Kinh (issue #124) keeps the counted set, so a new run
 * cannot re-farm a sentence already counted in this panel session. Xoá hành
 * trình is an explicit fresh profile: it clears the counted set and the pending
 * buffer, so the new journey counts from zero. Catches around storage are deliberate:
 * a failed read keeps the hook unloaded (no default write), and a failed write
 * leaves the in-memory profile intact for the next check to persist again.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { DictationCheckedEvent } from '@/features/dictation/hooks/useDictation';
import {
  countDictationGameCheck,
  createDefaultDictationGameProfile,
  dictationGameCheckKey,
  prestigeDictationGameSession,
  resetDictationGameSession,
  unlockAllDictationGameProfile,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameReward,
  type DictationGameScriptureId,
} from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

import type { DictationGameSaveStatus } from '../copy';

export type UseDictationGameInput = {
  /** Mirrors `Settings.dictationGame`; false stops loading and updating. */
  enabled: boolean;
};

export type DictationGameController = {
  enabled: boolean;
  /** Null until the first read resolves; the HUD stays hidden meanwhile. */
  profile: DictationGameProfile | null;
  /** Last counted reward in this panel session, for the HUD reward line. */
  reward: DictationGameReward | null;
  /**
   * Page just unlocked by a counted check; null when the dialog is closed.
   * The engine only reports newly stored ids, so replay/prestige never
   * re-opens a page here.
   */
  scripture: DictationGameScriptureId | null;
  /** Best-effort persistence state of the latest counted check. */
  saveStatus: DictationGameSaveStatus;
  /** Dismiss the auto-opened page; it stays closed for this unlock. */
  dismissScripture: () => void;
  /**
   * Thỉnh Kinh at 81: reset the journey, keep level/XP/streak/collections and
   * increment `runs`. Returns false when the journey has not reached 81.
   */
  prestige: () => boolean;
  /**
   * Xoá hành trình: wipe the whole game profile and clear this panel session's
   * counted set, so a fresh journey counts from zero. Dictation sessions,
   * drafts and video progress are untouched.
   */
  resetGame: () => void;
  /**
   * Open every chapter page and ngộ line and put the journey at 81, keeping
   * level/XP/streak/runs/totals. Loads storage first when the game is off.
   * Returns false only when the profile cannot be read or saved.
   */
  unlockAll: () => Promise<boolean>;
  /** Pass to `useDictation({ onChecked })`; stable across renders. */
  onChecked: (event: DictationCheckedEvent) => void;
};

type PendingCheck = {
  key: string;
  result: DictationGameCheckedResult;
};

export function useDictationGame({
  enabled,
}: UseDictationGameInput): DictationGameController {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
  const [reward, setReward] = useState<DictationGameReward | null>(null);
  const [scripture, setScripture] =
    useState<DictationGameScriptureId | null>(null);
  const [saveStatus, setSaveStatus] =
    useState<DictationGameSaveStatus>('idle');

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const profileRef = useRef<DictationGameProfile | null>(null);
  const countedRef = useRef<ReadonlySet<string>>(new Set());
  const pendingRef = useRef<PendingCheck[]>([]);
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const loadingPromiseRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Serialize whole-profile writes; a later check's profile always wins. */
  const persist = useCallback(
    (next: DictationGameProfile): Promise<boolean> => {
      if (mountedRef.current) {
        setSaveStatus('saving');
      }
      const write = writeChainRef.current
        .then(() => getRiffStorage().putDictationGame(next))
        .then(() => {
          if (mountedRef.current) {
            setSaveStatus('saved');
          }
          return true;
        })
        .catch(() => {
          // Best effort: the in-memory profile stays correct and the next
          // counted check persists the whole profile again.
          if (mountedRef.current) {
            setSaveStatus('error');
          }
          return false;
        });
      writeChainRef.current = write.then(() => undefined);
      return write;
    },
    [],
  );

  /**
   * Apply one checked sentence to the live refs. Returns null when the key
   * was already counted in this panel session.
   */
  const applyCheck = useCallback(
    (
      key: string,
      result: DictationGameCheckedResult,
    ): DictationGameReward | null => {
      const current = profileRef.current;
      if (current === null) {
        return null;
      }
      const outcome = countDictationGameCheck(
        current,
        countedRef.current,
        key,
        result,
      );
      if (outcome.reward === null) {
        return null;
      }
      profileRef.current = outcome.profile;
      countedRef.current = outcome.counted;
      if (mountedRef.current) {
        setProfile(outcome.profile);
        setReward(outcome.reward);
        if (outcome.reward.scriptureId !== null) {
          setScripture(outcome.reward.scriptureId);
        }
      }
      return outcome.reward;
    },
    [],
  );

  // Load before any write. A failed read must not be replaced by a default
  // write; the pending buffer is kept and the next enable/remount retries.
  useEffect(() => {
    if (!enabled || loadedRef.current || loadingRef.current) {
      return;
    }
    loadingRef.current = true;

    const load = (async () => {
      try {
        const stored = await getRiffStorage().getDictationGame();
        loadedRef.current = true;
        const base = stored ?? createDefaultDictationGameProfile();
        profileRef.current = base;
        if (mountedRef.current) {
          setProfile(base);
        }

        const pending = pendingRef.current;
        pendingRef.current = [];
        pendingKeysRef.current = new Set();
        if (!enabledRef.current) {
          return;
        }

        let appliedCount = 0;
        for (const check of pending) {
          if (applyCheck(check.key, check.result) !== null) {
            appliedCount += 1;
          }
        }
        const next = profileRef.current;
        if (appliedCount > 0 && next !== null) {
          persist(next);
        }
      } catch {
        // Keep profileRef null and buffer future checks; never write defaults.
      } finally {
        loadingRef.current = false;
      }
    })();
    loadingPromiseRef.current = load;
    void load.finally(() => {
      if (loadingPromiseRef.current === load) {
        loadingPromiseRef.current = null;
      }
    });
  }, [applyCheck, enabled, persist]);

  const onChecked = useCallback(
    (event: DictationCheckedEvent): void => {
      if (!enabledRef.current) {
        return;
      }
      const result: DictationGameCheckedResult = {
        correct: event.result.correct,
        near: event.result.near,
        missing: event.result.missing,
        wrong: event.result.wrong,
        total: event.result.total,
        extras: event.result.extras,
      };
      const key = dictationGameCheckKey(event.videoId, event.segment.id);

      // A check can land before the first read resolves; applying it against
      // a default profile would clobber the stored journey, so buffer it.
      if (!loadedRef.current || profileRef.current === null) {
        if (!pendingKeysRef.current.has(key)) {
          pendingKeysRef.current.add(key);
          pendingRef.current.push({ key, result });
        }
        return;
      }

      if (applyCheck(key, result) !== null) {
        const next = profileRef.current;
        if (next !== null) {
          persist(next);
        }
      }
    },
    [applyCheck, persist],
  );

  const dismissScripture = useCallback((): void => {
    setScripture(null);
  }, []);

  /**
   * Thỉnh Kinh. The pure transition keeps the panel-session counted set, so a
   * sentence already counted cannot pay again in the new run. The guard keeps
   * a stray call from resetting a run in progress.
   */
  const prestige = useCallback((): boolean => {
    const current = profileRef.current;
    if (current === null) {
      return false;
    }
    const outcome = prestigeDictationGameSession(
      current,
      countedRef.current,
    );
    if (!outcome.prestiged) {
      return false;
    }
    profileRef.current = outcome.profile;
    countedRef.current = outcome.counted;
    if (mountedRef.current) {
      setProfile(outcome.profile);
      setReward(null);
      setScripture(null);
    }
    persist(outcome.profile);
    return true;
  }, [persist]);

  /**
   * Xoá hành trình. An explicit reset starts a new profile and a new counting
   * slate; the pending buffer is dropped so pre-reset checks cannot land in
   * the fresh journey. Nothing outside `game:dictation` is written.
   */
  const resetGame = useCallback((): void => {
    const outcome = resetDictationGameSession();
    profileRef.current = outcome.profile;
    countedRef.current = outcome.counted;
    pendingRef.current = [];
    pendingKeysRef.current = new Set();
    if (mountedRef.current) {
      setProfile(outcome.profile);
      setReward(null);
      setScripture(null);
    }
    persist(outcome.profile);
  }, [persist]);

  /**
   * Demo unlock. With the game on, the loaded profile is patched in memory and
   * written through the same chain as counted checks, so the next check can
   * never overwrite the unlocked collections with a stale profile. With the
   * game off, the stored profile is read first (or a fresh one is created)
   * because the load effect never ran.
   */
  const unlockAll = useCallback(async (): Promise<boolean> => {
    // If the first storage read is still in flight, wait for it before
    // patching; otherwise its late resolution could overwrite the unlock.
    if (profileRef.current === null && loadingPromiseRef.current !== null) {
      await loadingPromiseRef.current;
    }

    let base = profileRef.current;
    if (base === null) {
      try {
        base =
          (await getRiffStorage().getDictationGame()) ??
          createDefaultDictationGameProfile();
      } catch {
        return false;
      }
    }

    const next = unlockAllDictationGameProfile(base);
    profileRef.current = next;
    loadedRef.current = true;
    if (mountedRef.current) {
      setProfile(next);
      setReward(null);
      setScripture(null);
    }
    return persist(next);
  }, [persist]);

  return {
    enabled,
    profile,
    reward,
    scripture,
    saveStatus,
    dismissScripture,
    prestige,
    resetGame,
    unlockAll,
    onChecked,
  };
}
