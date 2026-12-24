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
  canPrestigeDictationGameProfile,
  createDefaultDictationGameProfile,
  prestigeDictationGameProfile,
  resetDictationGameProfile,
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
  // Nothing graded (a sentence of fillers) is not a check.
  if (counted.has(key) || result.total === 0) {
    return { counted, profile, reward: null };
  }

  const check = applyDictationGameCheck(profile, result, options);
  const next = new Set(counted);
  next.add(key);
  return { counted: next, profile: check.profile, reward: check.reward };
}

export type DictationGamePrestigeSession = {
  profile: DictationGameProfile;
  /** Unchanged instance: prestige keeps the panel-session anti-farm set. */
  counted: ReadonlySet<string>;
  /** False when the journey has not reached tribulation 81 yet. */
  prestiged: boolean;
};

/**
 * Thỉnh Kinh through the panel hook. The counted set survives prestige: the
 * anti-farm rule is scoped to the panel session, so a sentence already counted
 * cannot pay again just because a new run started. A profile that has not
 * reached 81 is returned untouched.
 */
export function prestigeDictationGameSession(
  profile: DictationGameProfile,
  counted: ReadonlySet<string>,
  now = Date.now(),
): DictationGamePrestigeSession {
  if (!canPrestigeDictationGameProfile(profile)) {
    return { profile, counted, prestiged: false };
  }
  return {
    profile: prestigeDictationGameProfile(profile, now),
    counted,
    prestiged: true,
  };
}

export type DictationGameResetSession = {
  profile: DictationGameProfile;
  /** Fresh set: an explicit reset starts counting from zero again. */
  counted: ReadonlySet<string>;
};

/**
 * Xoá hành trình through the panel hook. The whole game profile is replaced
 * by the default, and the panel-session counted set is cleared so the fresh
 * journey counts from zero. Dictation sessions, drafts and video progress are
 * owned elsewhere and are never touched here.
 */
export function resetDictationGameSession(
  now = Date.now(),
): DictationGameResetSession {
  return { profile: resetDictationGameProfile(now), counted: new Set() };
}

/**
 * The profile the panel hook builds on once a storage read resolves. A live
 * in-memory profile wins over the read: it was itself read from storage and
 * every write since then came from it, so a read that started earlier (the
 * enabled load racing a hidden command applied while the game was off) can
 * only be stale. Without a live profile the stored one is used, and a missing
 * one starts fresh.
 */
export function dictationGameSessionBase(
  live: DictationGameProfile | null,
  stored: DictationGameProfile | null,
  now = Date.now(),
): DictationGameProfile {
  return live ?? stored ?? createDefaultDictationGameProfile(now);
}
