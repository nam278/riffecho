/**
 * Tây Du Ký game profile for mobile (tickets #174/#179, spec §6.5/§6.6):
 * the shared app-session counted set + serialized writes around the pure
 * `lib/dictation-game` engine — the mobile port of the extension's
 * `useDictationGame` minus its scripture-dialog/save-status surface. One
 * counted check per video+segment per app session across BOTH Nghe chép
 * and Luyện (same key semantics as the extension); only an explicit
 * Kiểm tra commits — retry/skip/next and an empty/error transcript never
 * reach this hook.
 *
 * Hidden commands (extension parity): typing `RIFFECHO_PERFECT` /
 * `RIFFECHO_BOSS` / `RIFFECHO_QUYEN` as the Nghe chép answer applies only
 * the command patch to the journey — no XP/ngộ for that sentence — and
 * still applies while the game is off (Tàng Kinh Các stays readable), by
 * reading and writing the stored profile directly. A normal check
 * (including the per-sentence `RIFFECHO` bypass, already diffed perfect
 * upstream) never touches the profile while the game is off. Turning the
 * game off never deletes the stored profile (`game:dictation`).
 *
 * Thỉnh Kinh (`prestigeDictationGameSession`) keeps the counted set;
 * Xoá hành trình (`resetDictationGameSession`) starts a fresh profile and
 * a fresh counting slate. A failed read keeps the hook unloaded (no
 * default write) and buffers checks, mirroring the extension's
 * load-before-write discipline.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { DictationBypassAction, DictationResult } from '@riff/lib/dictation';
import {
  applyDictationGameCommand,
  countDictationGameCheck,
  dictationGameCheckKey,
  dictationGameSessionBase,
  prestigeDictationGameSession,
  resetDictationGameSession,
  type DictationGameCheckedResult,
  type DictationGameCommand,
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
   * this session. A bypass action of `unlock`/`boss`/`volume` applies
   * only that hidden command (even while off) and never counts a check;
   * `sentence`/null is an ordinary counted check.
   */
  onChecked: (
    videoId: string,
    segmentId: string,
    result: DictationResult,
    bypassAction?: DictationBypassAction | null,
  ) => void;
  /**
   * Thỉnh Kinh at 81: next run, counted set kept. Resolves true only
   * when the new profile was persisted (#185 review); false when not
   * eligible or the write failed (in-memory state still advances and
   * the next successful persist writes the whole profile).
   */
  prestige: () => Promise<boolean>;
  /**
   * Xoá hành trình: fresh profile + fresh counted set. Resolves true
   * only when persisted (#185 review), so callers show the wiped
   * confirmation exclusively on a real write.
   */
  resetGame: () => Promise<boolean>;
};

type CommandEntry = { command: DictationGameCommand };

type PendingEvent =
  | { kind: 'check'; key: string; result: DictationGameCheckedResult }
  | { kind: 'action'; entry: CommandEntry };

function commandFor(
  action: 'unlock' | 'boss' | 'volume',
): DictationGameCommand {
  return action === 'volume' ? { action, targetRuns: null } : { action };
}

function isGameCommand(
  bypass: DictationBypassAction | null | undefined,
): bypass is 'unlock' | 'boss' | 'volume' {
  return bypass === 'unlock' || bypass === 'boss' || bypass === 'volume';
}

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
  const pendingRef = useRef<PendingEvent[]>([]);
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  /**
   * The last hidden command received this app session. The load effect
   * re-applies it after the first storage read, so an in-flight read can
   * never overwrite a command that landed while the game was off or
   * still loading.
   */
  const pendingLoadActionRef = useRef<CommandEntry | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * Serialize whole-profile writes; the latest state always wins.
   * Resolves false instead of rejecting (#185 review): fire-and-forget
   * callers (checks) stay safe, while explicit reset/prestige await the
   * result and only report success on a real write. The in-memory
   * profile stays correct either way — the next persisted change writes
   * the whole profile again.
   */
  const persist = useCallback(
    (next: DictationGameProfile): Promise<boolean> => {
      const run = writeChainRef.current
        .then(() => storage.putDictationGame(next))
        .then(() => true)
        .catch(() => false);
      writeChainRef.current = run.then(() => undefined);
      return run;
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

  /**
   * Apply one hidden command to the live profile. Returns true when the
   * journey changed; the caller owns persistence so the load effect can
   * apply queued commands before its single write.
   */
  const applyActionToLive = useCallback((entry: CommandEntry): boolean => {
    const current = profileRef.current;
    if (current === null) return false;
    const outcome = applyDictationGameCommand(current, entry.command);
    // Pin the resolved command (the RIFFECHO_QUYEN target) for any replay.
    entry.command = outcome.command;
    const next = outcome.profile;
    if (next === current) return false;
    profileRef.current = next;
    loadedRef.current = true;
    if (mountedRef.current) {
      setProfile(next);
      setReward(null);
    }
    return true;
  }, []);

  /**
   * Apply a hidden command while the game is off: load the stored profile
   * (or keep the live one), patch it, and persist — Tàng Kinh Các is
   * readable while off, so commands still land.
   */
  const applyStoredAction = useCallback(
    async (entry: CommandEntry): Promise<void> => {
      if (profileRef.current === null) {
        let stored: DictationGameProfile | null;
        try {
          stored = await storage.getDictationGame();
        } catch {
          return;
        }
        profileRef.current = dictationGameSessionBase(
          profileRef.current,
          stored,
        );
      }
      if (!applyActionToLive(entry)) return;
      const next = profileRef.current;
      if (next !== null) persist(next);
    },
    [applyActionToLive, persist, storage],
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
          if (event.kind === 'check') {
            if (enabledRef.current && applyCheck(event.key, event.result)) {
              applied += 1;
            }
          } else if (applyActionToLive(event.entry)) {
            applied += 1;
          }
        }
        // Re-apply the last command after the read (idempotent by lib
        // contract): an in-flight read must never clobber it.
        let actionChanged = false;
        const requestedAction = pendingLoadActionRef.current;
        if (requestedAction !== null && applyActionToLive(requestedAction)) {
          actionChanged = true;
        }
        if ((applied > 0 || actionChanged) && profileRef.current !== null) {
          persist(profileRef.current);
        }
      } catch {
        // Keep the hook unloaded; buffered checks stay buffered.
      } finally {
        loadingRef.current = false;
      }
    })();
  }, [applyActionToLive, applyCheck, enabled, persist, storage]);

  const onChecked = useCallback(
    (
      videoId: string,
      segmentId: string,
      result: DictationResult,
      bypassAction?: DictationBypassAction | null,
    ) => {
      // Global commands. They are command-only: the sentence is already
      // checked as perfect upstream, but these codes add no XP/ngộ for it.
      if (isGameCommand(bypassAction)) {
        const entry: CommandEntry = {
          command: commandFor(bypassAction),
        };
        pendingLoadActionRef.current = entry;
        if (!enabledRef.current) {
          void applyStoredAction(entry);
          return;
        }
        if (!loadedRef.current || profileRef.current === null) {
          pendingRef.current.push({ kind: 'action', entry });
          return;
        }
        if (applyActionToLive(entry) && profileRef.current !== null) {
          persist(profileRef.current);
        }
        return;
      }

      if (!enabledRef.current) return;
      const picked = checkedResult(result);
      const key = dictationGameCheckKey(videoId, segmentId);
      if (!loadedRef.current || profileRef.current === null) {
        if (!pendingKeysRef.current.has(key)) {
          pendingKeysRef.current.add(key);
          pendingRef.current.push({ kind: 'check', key, result: picked });
        }
        return;
      }
      if (applyCheck(key, picked) !== null && profileRef.current !== null) {
        persist(profileRef.current);
      }
    },
    [applyActionToLive, applyCheck, applyStoredAction, persist],
  );

  /**
   * Thỉnh Kinh. The pure transition keeps the app-session counted set, so
   * a sentence already counted cannot pay again in the new run.
   */
  const prestige = useCallback((): Promise<boolean> => {
    const current = profileRef.current;
    if (current === null) return Promise.resolve(false);
    const outcome = prestigeDictationGameSession(current, countedRef.current);
    if (!outcome.prestiged) return Promise.resolve(false);
    profileRef.current = outcome.profile;
    countedRef.current = outcome.counted;
    if (mountedRef.current) {
      setProfile(outcome.profile);
      setReward(null);
    }
    return persist(outcome.profile);
  }, [persist]);

  /**
   * Xoá hành trình. An explicit reset starts a new profile and a new
   * counting slate; the pending buffer is dropped so pre-reset checks
   * cannot land in the fresh journey. Only `game:dictation` is written.
   */
  const resetGame = useCallback((): Promise<boolean> => {
    const outcome = resetDictationGameSession();
    profileRef.current = outcome.profile;
    countedRef.current = outcome.counted;
    pendingRef.current = [];
    pendingKeysRef.current = new Set();
    pendingLoadActionRef.current = null;
    if (mountedRef.current) {
      setProfile(outcome.profile);
      setReward(null);
    }
    return persist(outcome.profile);
  }, [persist]);

  return { enabled, profile, reward, onChecked, prestige, resetGame };
}
