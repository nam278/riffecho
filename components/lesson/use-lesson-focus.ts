/**
 * A tap on the Mẫu câu tab often removes the button it was on. Focus then goes
 * where the result is, unless the learner has moved elsewhere meanwhile.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { LessonState } from '@/lib/lesson-runner';

export type LessonAction = 'create' | 'more' | 'redo' | 'remove';

/** The elements of the view the focus may land on: `data-lesson-focus`. */
type Target = LessonAction | 'stop' | 'retry' | 'setup' | 'prompt' | 'heading';

export const lessonTarget = (target: Target) =>
  `[data-lesson-focus="${target}"]`;

/** What takes the place of a removed lesson, first found. */
export const AFTER_REMOVAL = (['create', 'setup', 'prompt'] as const).map(
  lessonTarget,
);

function firstOf(root: HTMLElement, selectors: readonly string[]) {
  for (const selector of selectors) {
    const found = root.querySelector<HTMLElement>(selector);
    if (found) return found;
  }
  return null;
}

export function useLessonFocus(
  state: LessonState,
  host: RefObject<HTMLElement | null>,
) {
  /** Whether the learner is still on this view. */
  const here = useRef(false);
  const pressed = useRef<LessonAction>('create');
  const [removed, setRemoved] = useState(false);
  const previous = useRef(state);

  useEffect(() => {
    const track = (event: Event) => {
      here.current =
        host.current?.contains(event.target as Node) === true;
    };
    document.addEventListener('focusin', track);
    // Safari focuses nothing on a tap.
    document.addEventListener('pointerdown', track, true);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track, true);
    };
  }, [host]);

  useEffect(() => {
    const was = previous.current;
    previous.current = state;
    if (was === state) return;
    const same = was.videoId === state.videoId;
    const gone = same && was.lesson !== null && state.lesson === null;
    setRemoved(
      (held) =>
        gone ||
        (held && same && state.lesson === null && state.status === 'idle'),
    );

    const root = host.current;
    const at = document.activeElement;
    if (!same || !root || !here.current) return;
    if (at !== null && at !== document.body && !root.contains(at)) return;
    const focus = (selectors: readonly string[], scroll: boolean) =>
      firstOf(root, selectors)?.focus({ preventScroll: !scroll });

    if (gone) {
      focus(AFTER_REMOVAL, true);
    } else if (state.status === 'loading') {
      if (was.status !== 'loading') focus([lessonTarget('stop')], true);
    } else if (was.status === 'loading') {
      const { added } = state;
      const made =
        state.status === 'ready' &&
        (added === null
          ? state.lesson !== was.lesson
          : added.phrases + added.grammar > 0);
      if (made) {
        // The view scrolls to the new cards itself.
        focus(['[data-lesson-new]', lessonTarget('heading')], false);
      } else {
        focus(
          [pressed.current, 'retry' as const, 'prompt' as const].map(
            lessonTarget,
          ),
          true,
        );
      }
    }
  }, [state, host]);

  /** The learner pressed one of the actions. */
  const press = useCallback((action: LessonAction) => {
    here.current = true;
    pressed.current = action;
  }, []);

  return { press, removed };
}
