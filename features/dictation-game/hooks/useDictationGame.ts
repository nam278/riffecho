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
import type { DictationBypassAction } from '@/lib/dictation';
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
   * Pass to `useDictation({ onChecked })`; stable across renders. The hidden
   * `RIFFECHO` phrase checks one sentence, `RIFFECHO_PERFECT` opens the whole
   * collection, `RIFFECHO_BOSS` jumps to just before the next boss and
   * `RIFFECHO_QUYEN` starts the next volume — the three commands through this
   * listener even while the game is off, without exposing a code field in
   * Settings.
   */
  onChecked: (event: DictationCheckedEvent) => void;
};

type DictationGameAction = Exclude<DictationBypassAction, 'sentence'>;

/**
 * A hidden command in flight. The box is shared by the pending buffer and the
 * load re-apply slot: applying it pins the `RIFFECHO_QUYEN` target in place,
 * so the re-apply after the first read can never skip a second volume.
 */
type CommandEntry = { command: DictationGameCommand };

function dictationGameCommandFor(
  action: DictationGameAction,
): DictationGameCommand {
  return action === 'volume'
    ? { action, targetRuns: null }
    : { action };
}

function isDictationGameAction(
  bypass: DictationBypassAction | null,
): bypass is DictationGameAction {
  return bypass === 'unlock' || bypass === 'boss' || bypass === 'volume';
}

type PendingEvent =
  | {
      kind: 'check';
      key: string;
      result: DictationGameCheckedResult;
    }
  | {
      kind: 'action';
      entry: CommandEntry;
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
  const pendingRef = useRef<PendingEvent[]>([]);
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const loadedRef = useRef(false);
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  /**
   * The last hidden command received in this panel session. The load effect
   * re-applies it after the first storage read, so an in-flight read can never
   * overwrite a command that landed while the game was off or still loading.
   */
  const pendingLoadActionRef = useRef<CommandEntry | null>(null);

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
   * Apply one hidden command to the live profile. Returns true when the
   * journey changed; the caller owns persistence so the load effect can apply
   * queued commands before its single write.
   */
  const applyActionToLive = useCallback(
    (entry: CommandEntry): boolean => {
      const current = profileRef.current;
      if (current === null) {
        return false;
      }
      const outcome = applyDictationGameCommand(current, entry.command);
      // Pin the resolved command (the RIFFECHO_QUYEN target) for any replay.
      entry.command = outcome.command;
      const next = outcome.profile;
      if (next === current) {
        return false;
      }
      profileRef.current = next;
      loadedRef.current = true;
      if (mountedRef.current) {
        setProfile(next);
        setReward(null);
        setScripture(null);
      }
      return true;
    },
    [],
  );

  /** Apply a command from the loaded hook and persist the whole profile. */
  const applyLiveAction = useCallback(
    (entry: CommandEntry): void => {
      if (!applyActionToLive(entry)) {
        return;
      }
      const next = profileRef.current;
      if (next !== null) {
        void persist(next);
      }
    },
    [applyActionToLive, persist],
  );

  /**
   * Hidden command while the game is off: Tàng Kinh Các is readable without
   * the game hook, so read the stored profile (or start fresh), apply the
   * command and write it through the same chain. A failed read never writes
   * defaults. If the enabled load resolves while this read is in flight, keep
   * that live profile instead of clobbering the checks it may have applied.
   */
  const applyStoredAction = useCallback(
    async (entry: CommandEntry): Promise<void> => {
      if (profileRef.current === null) {
        let stored: DictationGameProfile | null;
        try {
          stored = await getRiffStorage().getDictationGame();
        } catch {
          return;
        }
        profileRef.current = dictationGameSessionBase(
          profileRef.current,
          stored,
        );
      }
      if (!applyActionToLive(entry)) {
        return;
      }
      const next = profileRef.current;
      if (next !== null) {
        await persist(next);
      }
    },
    [applyActionToLive, persist],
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

    void (async () => {
      try {
        const stored = await getRiffStorage().getDictationGame();
        loadedRef.current = true;
        // A hidden command applied while the game was off may have read,
        // advanced and written the profile while this read was in flight;
        // keep that live profile so the late read cannot undo it (and the
        // buffered commands below build on it).
        const base = dictationGameSessionBase(profileRef.current, stored);
        profileRef.current = base;
        if (mountedRef.current) {
          setProfile(base);
        }

        const pending = pendingRef.current;
        pendingRef.current = [];
        pendingKeysRef.current = new Set();
        let appliedCount = 0;
        let actionChanged = false;
        for (const event of pending) {
          if (event.kind === 'check') {
            if (
              enabledRef.current &&
              applyCheck(event.key, event.result) !== null
            ) {
              appliedCount += 1;
            }
          } else if (applyActionToLive(event.entry)) {
            actionChanged = true;
          }
        }

        // A command may have landed while this read was in flight (or while
        // the game was off); re-apply the last one so the late base read
        // cannot restore the pre-command journey. PERFECT and QUYEN (through
        // its pinned target run) set absolute state, so re-applying them is
        // harmless. RIFFECHO_BOSS is
        // only idempotent while the profile still sits on its boundary: if the
        // checks replayed above moved it past that boundary, this re-apply
        // jumps to the next one. A pre-existing edge, kept as is.
        const requestedAction = pendingLoadActionRef.current;
        if (requestedAction !== null && applyActionToLive(requestedAction)) {
          actionChanged = true;
        }

        const next = profileRef.current;
        if ((appliedCount > 0 || actionChanged) && next !== null) {
          void persist(next);
        }
      } catch {
        // Keep profileRef null and buffer future checks; never write defaults.
      } finally {
        loadingRef.current = false;
      }
    })();
  }, [applyActionToLive, applyCheck, enabled, persist]);

  const onChecked = useCallback(
    (event: DictationCheckedEvent): void => {
      const bypass = event.bypass;

      // Global commands. They are command-only: the dictation sentence is
      // already checked as perfect, but these codes do not add XP/ngộ for that
      // sentence. The game profile gets only the command patch.
      if (isDictationGameAction(bypass)) {
        const entry: CommandEntry = {
          command: dictationGameCommandFor(bypass),
        };
        pendingLoadActionRef.current = entry;
        if (!enabledRef.current) {
          // Tàng Kinh Các is readable while the game is off, so the command
          // still applies to the stored profile.
          void applyStoredAction(entry);
          return;
        }
        if (!loadedRef.current || profileRef.current === null) {
          pendingRef.current.push({ kind: 'action', entry });
          return;
        }
        applyLiveAction(entry);
        return;
      }

      if (!enabledRef.current) {
        // The game is off, so a normal check (including the per-sentence
        // RIFFECHO bypass) must not touch the profile.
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
          pendingRef.current.push({ kind: 'check', key, result });
        }
        return;
      }

      if (applyCheck(key, result) !== null) {
        const next = profileRef.current;
        if (next !== null) {
          void persist(next);
        }
      }
    },
    [applyCheck, applyLiveAction, applyStoredAction, persist],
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
    pendingLoadActionRef.current = null;
    if (mountedRef.current) {
      setProfile(outcome.profile);
      setReward(null);
      setScripture(null);
    }
    persist(outcome.profile);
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
    onChecked,
  };
}
