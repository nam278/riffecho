/**
 * Tây Du Ký game for mobile (tickets #174/#179, spec §6.5/§6.6; store since
 * ticket H1): the React binding of `lib/dictation-game/store.ts`, the same
 * store the extension's `useDictationGame` uses, minus its save status. The
 * store owns the counted set (one counted check per video+segment per app
 * session across BOTH Nghe chép and Luyện; only an explicit Kiểm tra reaches
 * it) and every write of the two game keys.
 *
 * Hidden commands (extension parity): typing `RIFFECHO_PERFECT` /
 * `RIFFECHO_BOSS` / `RIFFECHO_QUYEN` as the Nghe chép answer applies only
 * the command to the journey — no XP/ngộ for that sentence — and still
 * applies while the game is off (Tàng Kinh Các stays readable). A normal
 * check (including the per-sentence `RIFFECHO` bypass, already diffed
 * perfect upstream) never counts while the game is off. Turning the game off
 * never deletes the stored game.
 */
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';

import type { DictationBypassAction, DictationResult } from '@riff/lib/dictation';
import {
  createDictationGameStore,
  dictationGameCheckedResult,
  type DictationGamePlay,
  type DictationGameProfile,
  type DictationGameReward,
  type DictationGameScriptureId,
  type DictationGameSkill,
} from '@riff/lib/dictation-game';
import type { RiffStorage } from '@riff/lib/storage';

export type DictationGameView = {
  enabled: boolean;
  /** Null until the first read resolves; the HUD stays hidden meanwhile. */
  profile: DictationGameProfile | null;
  /** Rage, boss damage, card tiers and daily progress; null like `profile`. */
  play: DictationGamePlay | null;
  /** Skill waiting for the next counted check. */
  armedSkill: DictationGameSkill | null;
  /** Arm one skill (null disarms); ignored without enough rage. */
  arm: (skill: DictationGameSkill | null) => void;
  /** Last counted reward this session, shown on its own sentence. */
  reward: DictationGameReward | null;
  /** Page a fallen boss just opened; null when none waits to be seen. */
  scripture: DictationGameScriptureId | null;
  /** Close that page; it stays closed for this unlock. */
  dismissScripture: () => void;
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
    sentence?: string,
  ) => void;
  /**
   * Thỉnh Kinh at 81: next run, counted set kept. Resolves true only
   * when the new run was persisted (#185 review); false when not
   * eligible or the write failed (the screen still advances and the
   * next change writes it too).
   */
  prestige: () => Promise<boolean>;
  /**
   * Xoá hành trình: fresh game + fresh counted set. Resolves true
   * only when persisted (#185 review), so callers show the wiped
   * confirmation exclusively on a real write.
   */
  resetGame: () => Promise<boolean>;
};

function isGameCommand(
  bypass: DictationBypassAction | null | undefined,
): bypass is 'unlock' | 'boss' | 'volume' {
  return bypass === 'unlock' || bypass === 'boss' || bypass === 'volume';
}

export function useDictationGame(
  storage: RiffStorage,
  enabled: boolean,
): DictationGameView {
  const store = useMemo(
    () => createDictationGameStore({ storage }),
    [storage],
  );
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const enabledRef = useRef(enabled);
  useEffect(() => {
    enabledRef.current = enabled;
  });

  useEffect(() => store.watch(), [store]);
  useEffect(() => {
    if (enabled) void store.load();
  }, [enabled, store]);

  const onChecked = useCallback(
    (
      videoId: string,
      segmentId: string,
      result: DictationResult,
      bypassAction?: DictationBypassAction | null,
      sentence?: string,
    ) => {
      if (isGameCommand(bypassAction)) {
        store.command(bypassAction);
        return;
      }
      if (!enabledRef.current) return;
      store.check(
        videoId,
        segmentId,
        dictationGameCheckedResult(result),
        sentence,
      );
    },
    [store],
  );

  return {
    enabled,
    profile: snapshot.profile,
    play: snapshot.play,
    reward: snapshot.reward,
    scripture: snapshot.scripture,
    dismissScripture: store.dismissScripture,
    armedSkill: snapshot.armedSkill,
    arm: store.arm,
    onChecked,
    prestige: store.prestige,
    resetGame: store.reset,
  };
}
