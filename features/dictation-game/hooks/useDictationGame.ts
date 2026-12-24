/**
 * The Tây Du Ký game for one extension panel (v1.32, issue #120; store since
 * ticket H1).
 *
 * `lib/dictation-game/store.ts` owns the counted set, the armed skill and
 * every write; this hook only binds it to React and `chrome.storage.local`.
 * The store applies each change to a fresh read under a cross-page lock, so
 * two open panels never erase each other, and it follows their writes.
 *
 * Turning the game off stops counting and hides the HUD but never deletes the
 * stored game. The three hidden commands still apply while it is off, because
 * Tàng Kinh Các stays readable.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import type { DictationCheckedEvent } from '@/features/dictation/hooks/useDictation';
import type { DictationBypassAction } from '@/lib/dictation';
import {
  canPrestigeDictationGameProfile,
  createDictationGameStore,
  dictationGameCheckedResult,
  type DictationGamePlay,
  type DictationGameProfile,
  type DictationGameReward,
  type DictationGameSaveStatus,
  type DictationGameScriptureId,
  type DictationGameSkill,
  type DictationGameStorage,
} from '@/lib/dictation-game';
import { getRiffStorage } from '@/lib/storage';

export type UseDictationGameInput = {
  /** Mirrors `Settings.dictationGame`; false stops loading and counting. */
  enabled: boolean;
};

export type DictationGameController = {
  enabled: boolean;
  /** Null until the first read resolves; the HUD stays hidden meanwhile. */
  profile: DictationGameProfile | null;
  /** Rage, boss damage, card tiers and daily progress; null like `profile`. */
  play: DictationGamePlay | null;
  /** Last counted reward in this panel session, for the HUD reward line. */
  reward: DictationGameReward | null;
  /**
   * Page just unlocked by a counted check; null when the dialog is closed.
   * The engine only reports newly stored ids, so replay/prestige never
   * re-opens a page here.
   */
  scripture: DictationGameScriptureId | null;
  /** Skill waiting for the next counted check. */
  armedSkill: DictationGameSkill | null;
  /** Arm one skill (null disarms); ignored without enough rage. */
  arm: (skill: DictationGameSkill | null) => void;
  /** Best-effort persistence state of the latest change. */
  saveStatus: DictationGameSaveStatus;
  /** Dismiss the auto-opened page; it stays closed for this unlock. */
  dismissScripture: () => void;
  /**
   * Thỉnh Kinh at 81: reset the journey, keep level/XP/streak/collections and
   * increment `runs`. Returns false when the journey has not reached 81.
   */
  prestige: () => boolean;
  /**
   * Xoá hành trình: wipe both game keys and clear this panel session's counted
   * set, so a fresh journey counts from zero. Dictation sessions, drafts and
   * video progress are untouched.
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
  onChecked: (event: DictationCheckedEvent, sentence?: string) => void;
};

/** Bound on first use, so the module loads outside an extension page. */
const extensionGameStorage: DictationGameStorage = {
  getDictationGameState: () => getRiffStorage().getDictationGameState(),
  updateDictationGame: (update) => getRiffStorage().updateDictationGame(update),
  watchDictationGame: (listener) =>
    getRiffStorage().watchDictationGame(listener),
};

function isDictationGameCommand(
  bypass: DictationBypassAction | null,
): bypass is Exclude<DictationBypassAction, 'sentence'> {
  return bypass === 'unlock' || bypass === 'boss' || bypass === 'volume';
}

export function useDictationGame({
  enabled,
}: UseDictationGameInput): DictationGameController {
  const [store] = useState(() =>
    createDictationGameStore({ storage: extensionGameStorage }),
  );
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => store.watch(), [store]);
  useEffect(() => {
    if (enabled) void store.load();
  }, [enabled, store]);

  const onChecked = useCallback(
    (event: DictationCheckedEvent, sentence?: string): void => {
      // Hidden commands are command-only: the sentence is already checked as
      // perfect, but it adds no XP or ngộ.
      if (isDictationGameCommand(event.bypass)) {
        store.command(event.bypass);
        return;
      }
      if (!enabledRef.current) return;
      store.check(
        event.videoId,
        event.segment.id,
        dictationGameCheckedResult(event.result),
        sentence,
      );
    },
    [store],
  );

  const prestige = useCallback((): boolean => {
    const { profile } = store.getSnapshot();
    if (profile === null || !canPrestigeDictationGameProfile(profile)) {
      return false;
    }
    void store.prestige();
    return true;
  }, [store]);

  const resetGame = useCallback((): void => {
    void store.reset();
  }, [store]);

  return {
    enabled,
    ...snapshot,
    arm: store.arm,
    dismissScripture: store.dismissScripture,
    prestige,
    resetGame,
    onChecked,
  };
}
