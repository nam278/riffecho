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

const TYPED_FIELDS = new Set(['email', 'password', 'search', 'tel', 'text', 'url']);

/** A field the learner has typed into and is still in. */
function typingNow(): boolean {
  const field = document.activeElement;
  if (
    !(field instanceof HTMLTextAreaElement) &&
    !(field instanceof HTMLInputElement && TYPED_FIELDS.has(field.type))
  ) {
    return false;
  }
  return !field.readOnly && field.value.trim() !== '';
}

/**
 * When the page of a fallen boss opens (rulings R2 and W2): `id` once it is
 * due. While the check that won it is the one in front, the page waits out its
 * strike. Once that is not so (the learner left the sentence, tried it again,
 * or the save landed late) it opens at once, unless the learner is typing or
 * recording: then it waits until that sentence is checked or left. It never
 * opens over a running take, and once open it stays open. Hand the result to
 * whatever shows the page and takes back for it.
 */
export function useAfterStrike<T extends string>(
  id: T | null,
  {
    onScreen,
    checked,
    sentence,
    recording,
  }: {
    /** The reward that opened the page is the one the panel is showing. */
    onScreen: boolean;
    /** The sentence on screen shows its check. */
    checked: boolean;
    /** The name of the sentence on screen (`rewardSentenceKey`). */
    sentence: string;
    /** A take runs or is being asked for. */
    recording: boolean;
  },
): T | null {
  const striking = useStrike(id);
  const inFront = onScreen && checked;
  const [opened, setOpened] = useState<T | null>(null);
  // Settled once per page, when it is first not behind its own strike: the
  // sentence the learner is at work on, or null.
  const [wait, setWait] = useState<{ id: T; on: string | null } | null>(null);
  const settled = wait !== null && wait.id === id;
  let heldOn = settled ? wait.on : null;
  if (id !== null && !settled && !inFront) {
    heldOn = recording || typingNow() ? sentence : null;
    setWait({ id, on: heldOn });
  } else if (settled && heldOn !== null && (heldOn !== sentence || checked)) {
    heldOn = null;
    setWait({ id: wait.id, on: null });
  }
  const due =
    id !== null && heldOn === null && !recording && (!striking || !inFront);
  if (due && opened !== id) setOpened(id);
  if (id === null && opened !== null) setOpened(null);
  if (id === null && wait !== null) setWait(null);
  return due || opened === id ? id : null;
}

/**
 * Whether leaving the check on screen (Thử lại) opens the page of a fallen
 * boss at once, so nothing may play or record under it. Asked before the
 * check is cleared.
 */
export function bossPageOpensNow(
  id: string | null,
  reward: { scriptureId: string | null } | null,
  checked: boolean,
): boolean {
  return checked && id !== null && reward?.scriptureId === id;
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
