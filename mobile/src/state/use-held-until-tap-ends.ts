/**
 * True as soon as `held` is, and false only once the tap that ended it has
 * landed. A panel that unfolds on blur would otherwise move the button under
 * the learner's finger before its click arrives (ticket H2).
 */
import { useEffect, useRef, useState } from 'react';

/** Long enough for the click that follows a released finger. */
const RELEASE_MS = 120;

export function useHeldUntilTapEnds(held: boolean): boolean {
  const [value, setValue] = useState(held);
  if (held && !value) setValue(true);
  const fingerDown = useRef(false);

  useEffect(() => {
    const down = () => {
      fingerDown.current = true;
    };
    const up = () => {
      fingerDown.current = false;
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
    };
  }, []);

  useEffect(() => {
    if (held) return;
    let timer = 0;
    const release = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setValue(false), RELEASE_MS);
    };
    if (!fingerDown.current) release();
    document.addEventListener('pointerup', release, true);
    document.addEventListener('pointercancel', release, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerup', release, true);
      document.removeEventListener('pointercancel', release, true);
    };
  }, [held]);

  return value;
}
