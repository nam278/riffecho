/**
 * Timing of the battle panel (ticket H2): when the strike plays, and which
 * sentence a reward belongs to. No rule of the game lives here.
 */

import { useEffect, useState } from 'react';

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
 * The reward, while the sentence it arrived on is on screen. Once the learner
 * moves on, the panel returns to the foe ahead and its skills.
 */
export function useSentenceReward<T extends object>(
  reward: T | null,
  sentence: string,
): T | null {
  const [state, setState] = useState<{
    reward: T | null;
    sentence: string | null;
  }>({ reward, sentence: null });

  if (state.reward !== reward) {
    setState({ reward, sentence });
  } else if (state.sentence !== null && state.sentence !== sentence) {
    setState({ reward, sentence: null });
  }

  return state.reward === reward && state.sentence === sentence ? reward : null;
}
