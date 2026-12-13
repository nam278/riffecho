/**
 * Tây Du Ký game profile for mobile (ticket #174, spec §6.5): the shared
 * panel-session counted set + serialized writes around the pure
 * `lib/dictation-game` engine — the mobile-minimal core of the
 * extension's `useDictationGame`. One counted check per video+segment
 * per app session across BOTH Nghe chép and Luyện (the same key
 * semantics as the extension); only an explicit Kiểm tra commits —
 * retry/skip/next and an empty/error transcript never reach this hook.
 *
 * Deliberately mobile-minimal for P2: no hidden `RIFFECHO*` commands,
 * prestige, reset, or scripture dialog yet (they land with their own
 * phases); the HUD shows level/XP/streak plus the last reward line.
 * Turning the game off stops commits and hides the HUD; the stored
 * profile (`game:dictation`) is never deleted here. A failed read
 * keeps the hook unloaded (no default write) and buffers checks,
 * mirroring the extension's load-before-write discipline.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DictationResult } from '@riff/lib/dictation';
import {
  countDictationGameCheck,
  dictationGameCheckKey,
  dictationGameSessionBase,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameReward,
} from '@riff/lib/dictation-game';
import type { RiffStorage } from '@riff/lib/storage';

export type DictationGameView = {
  enabled: boolean;
  /** Null until the first read resolves; the HUD stays hidden meanwhile. */
  profile: DictationGameProfile | null;
  /** Last counted reward this session, for the HUD reward line. */
  reward: DictationGameReward | null;
  /**
   * Report one explicit check (Nghe chép Kiểm tra or Luyện Kiểm tra).
   * No-ops while the game is off or the sentence was already counted
   * this session.
   */
  onChecked: (
    videoId: string,
    segmentId: string,
    result: DictationResult,
  ) => void;
};

type PendingCheck = {
  key: string;
  result: DictationGameCheckedResult;
};

function checkedResult(result: DictationResult): DictationGameCheckedResult {
  return {
    correct: result.correct,
    near: result.near,
    missing: result.missing,
    wrong: result.wrong,
    total: result.total,
    extras: result.extras,
  };
}

export function useDictationGame(
  storage: RiffStorage,
  enabled: boolean,
): DictationGameView {
  const [profile, setProfile] = useState<DictationGameProfile | null>(null);
  const [reward, setReward] = useState<DictationGameReward | null>(null);

  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  });
  const profileRef = useRef<DictationGameProfile | null>(null);
  const countedRef = useRef<ReadonlySet<string>>(new Set());
  const pendingRef = useRef<PendingCheck[]>([]);
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Serialize whole-profile writes; the latest counted check wins. */
  const persist = useCallback(
    (next: DictationGameProfile): void => {
      writeChainRef.current = writeChainRef.current
        .then(() => storage.putDictationGame(next))
        .catch(() => {
          // Best effort: the in-memory profile stays correct and the next
          // counted check persists the whole profile again.
        });
    },
    [storage],
  );

  const applyCheck = useCallback(
    (key: string, result: DictationGameCheckedResult) => {
      const current = profileRef.current;
      if (current === null) return null;
      const outcome = countDictationGameCheck(
        current,
        countedRef.current,
        key,
        result,
      );
      if (outcome.reward === null) return null;
      profileRef.current = outcome.profile;
      countedRef.current = outcome.counted;
      if (mountedRef.current) {
        setProfile(outcome.profile);
        setReward(outcome.reward);
      }
      return outcome.reward;
    },
    [],
  );

  // Load before any write; a failed read never writes defaults over the
  // stored journey (the buffer is kept for the next enable/remount).
  useEffect(() => {
    if (!enabled || loadedRef.current || loadingRef.current) return;
    loadingRef.current = true;
    void (async () => {
      try {
        const stored = await storage.getDictationGame();
        loadedRef.current = true;
        const base = dictationGameSessionBase(profileRef.current, stored);
        profileRef.current = base;
        if (mountedRef.current) {
          setProfile(base);
        }
        const pending = pendingRef.current;
        pendingRef.current = [];
        pendingKeysRef.current = new Set();
        let applied = 0;
        for (const event of pending) {
          if (enabledRef.current && applyCheck(event.key, event.result)) {
            applied += 1;
          }
        }
        if (applied > 0 && profileRef.current !== null) {
          persist(profileRef.current);
        }
      } catch {
        // Keep the hook unloaded; buffered checks stay buffered.
      } finally {
        loadingRef.current = false;
      }
    })();
  }, [applyCheck, enabled, persist, storage]);

  const onChecked = useCallback(
    (videoId: string, segmentId: string, result: DictationResult) => {
      if (!enabledRef.current) return;
      const picked = checkedResult(result);
      const key = dictationGameCheckKey(videoId, segmentId);
      if (!loadedRef.current || profileRef.current === null) {
        if (!pendingKeysRef.current.has(key)) {
          pendingKeysRef.current.add(key);
          pendingRef.current.push({ key, result: picked });
        }
        return;
      }
      if (applyCheck(key, picked) !== null && profileRef.current !== null) {
        persist(profileRef.current);
      }
    },
    [applyCheck, persist],
  );

  return { enabled, profile, reward, onChecked };
}
