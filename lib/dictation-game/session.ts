/**
 * Panel-session counting rules for the Tây Du Ký game (v1.32, issue #120).
 *
 * One counted check per video + segment for the lifetime of the side-panel
 * session. `useDictationGame` owns the set; this module makes the decision
 * pure and testable without React or storage. Retry, restart and a stale
 * re-check all reuse the same key, so they never farm XP or tribulations.
 */

import { DICTATION_NO_VIDEO_KEY } from '../dictation';

import {
  applyDictationGameCheck,
  type DictationGameCheckOptions,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameReward,
} from './profile';

/** Stable accumulator key; `null` covers the no-video placeholder. */
export function dictationGameCheckKey(
  videoId: string | null,
  segmentId: string,
): string {
  return `${videoId ?? DICTATION_NO_VIDEO_KEY}|${segmentId}`;
}

export type DictationGameCountedCheck = {
  /** Unchanged instance when the key was already counted. */
  counted: ReadonlySet<string>;
  /** Unchanged instance when the key was already counted. */
  profile: DictationGameProfile;
  /** The applied reward, or null when this check was a duplicate. */
  reward: DictationGameReward | null;
};

/**
 * Count one checked sentence unless its key already fired in this panel
 * session. The returned set is a fresh copy, so callers can replace their
 * ref without mutating history.
 */
export function countDictationGameCheck(
  profile: DictationGameProfile,
  counted: ReadonlySet<string>,
  key: string,
  result: DictationGameCheckedResult,
  options: DictationGameCheckOptions = {},
): DictationGameCountedCheck {
  if (counted.has(key)) {
    return { counted, profile, reward: null };
  }

  const check = applyDictationGameCheck(profile, result, options);
  const next = new Set(counted);
  next.add(key);
  return { counted: next, profile: check.profile, reward: check.reward };
}
