/**
 * Timing of the battle panel (ticket H2): when the strike plays, and which
 * sentence a reward belongs to. No rule of the game lives here.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

/** Words land, the HP drops and the combo pops within this; then the card. */
export const BATTLE_STRIKE_MS = 900;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * True while the strike for a new reward plays. A panel mounted with a reward
 * shows where it ended, and so does reduced motion.
 */
export function useStrike(key: object | string | null): boolean {
  const [state, setState] = useState({ key, striking: false });
  if (state.key !== key) {
    setState({ key, striking: key !== null && !prefersReducedMotion() });
  }

  useEffect(() => {
    if (!state.striking) return;
    const timer = setTimeout(
      () => setState((current) => ({ ...current, striking: false })),
      BATTLE_STRIKE_MS,
    );
    return () => clearTimeout(timer);
  }, [state.key, state.striking]);

  return state.striking;
}

/**
 * A boss page waits out the strike that won it (ruling R2): `id` once that
 * beat is over, at once under reduced motion or when mounted with it. It
 * follows the page, not the sentence, so moving on never loses it. Hand the
 * result to whatever shows the page and takes back for it.
 */
export function useAfterStrike<T extends string>(id: T | null): T | null {
  return useStrike(id) ? null : id;
}

/**
 * The reward of the check sent from the sentence on screen, for both apps.
 *
 * `mark` names that sentence as the check is sent: the reward the game writes
 * next is its own, however late it arrives. `shownOn`, called once per render
 * with the sentence now on screen, gives that reward only there; once the
 * learner moves on it is dropped for good. A check that did not count leaves
 * the earlier reward in place, which is not shown again.
 */
export function useSentenceReward<T extends object>(reward: T | null) {
  const [checked, setChecked] = useState<{
    sentence: string;
    before: T | null;
  } | null>(null);
  const latest = useRef(reward);
  latest.current = reward;

  const mark = useCallback((sentence: string) => {
    setChecked({ sentence, before: latest.current });
  }, []);

  const shownOn = (sentence: string): T | null => {
    if (checked === null) return null;
    if (checked.sentence !== sentence) {
      setChecked(null);
      return null;
    }
    return reward !== checked.before ? reward : null;
  };

  return { mark, shownOn };
}
