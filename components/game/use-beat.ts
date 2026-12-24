/**
 * Timing of the battle panel (ticket H2): when the strike plays, and which
 * sentence a reward belongs to. No rule of the game lives here.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { dictationGameCheckKey } from '@/lib/dictation-game';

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
  // Also the answer of the render that first sees the key: a caller that
  // acts while rendering must not take it for a strike already over.
  let { striking } = state;
  if (state.key !== key) {
    striking = key !== null && !prefersReducedMotion();
    setState({ key, striking });
  }

  useEffect(() => {
    if (!state.striking) return;
    const timer = setTimeout(
      () => setState((current) => ({ ...current, striking: false })),
      BATTLE_STRIKE_MS,
    );
    return () => clearTimeout(timer);
  }, [state.key, state.striking]);

  return striking;
}

/**
 * A boss page waits out the strike that won it (ruling R2): `id` once that
 * beat is over, at once under reduced motion or when mounted with it. When
 * the strike leaves the screen first (the learner moved on), the page opens
 * at that moment; it never opens over a running take. Once open it stays
 * open. Hand the result to whatever shows the page and takes back for it.
 */
export function useAfterStrike<T extends string>(
  id: T | null,
  {
    onScreen,
    recording,
  }: {
    /** The reward that opened the page is the one the panel is showing. */
    onScreen: boolean;
    /** A take runs or is being asked for. */
    recording: boolean;
  },
): T | null {
  const striking = useStrike(id);
  const [opened, setOpened] = useState<T | null>(null);
  const due = id !== null && !recording && (!striking || !onScreen);
  if (due && opened !== id) setOpened(id);
  if (id === null && opened !== null) setOpened(null);
  return due || opened === id ? id : null;
}

/** The name of the sentence a check is sent from; it is built only here. */
export function rewardSentenceKey(
  videoId: string | null,
  segmentId: string | null | undefined,
  mode: string,
): string {
  return `${dictationGameCheckKey(videoId, segmentId ?? '')}|${mode}`;
}

/**
 * The reward of the check sent from the sentence on screen, for both apps.
 *
 * A check carries its sentence's name (`rewardSentenceKey`) into its reward,
 * so the reward is shown only there, however late the game writes it; once
 * the learner moves on it is dropped for good. `mark`, called as a check is
 * sent, takes the standing reward down: a check that did not count leaves it
 * in the game, and it is not shown again. `shownOn` is called once per render
 * with the sentence now on screen.
 */
export function useSentenceReward<T extends { sentence?: string }>(
  reward: T | null,
) {
  // A reward that was there at mount belongs to an earlier screen.
  const [dropped, setDropped] = useState(reward);
  const latest = useRef(reward);
  latest.current = reward;

  const mark = useCallback(() => setDropped(latest.current), []);

  const shownOn = (sentence: string): T | null => {
    if (reward === null || reward === dropped) return null;
    if (reward.sentence !== sentence) {
      setDropped(reward);
      return null;
    }
    return reward;
  };

  return { mark, shownOn };
}
