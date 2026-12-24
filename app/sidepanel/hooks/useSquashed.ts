import { useCallback, useRef, useState } from 'react';

/** Under this an element shows too little of anything to be used. */
const MIN_USABLE_PX = 24;

/**
 * Watches one element's height: `squashed` while the layout around it leaves
 * it next to nothing, so what is in it can be taken out of the focus order.
 */
export function useSquashed(): [(node: HTMLElement | null) => void, boolean] {
  const [squashed, setSquashed] = useState(false);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (node === null || typeof ResizeObserver === 'undefined') {
      return;
    }
    observer.current = new ResizeObserver(([entry]) => {
      if (entry) {
        setSquashed(entry.contentRect.height < MIN_USABLE_PX);
      }
    });
    observer.current.observe(node);
  }, []);
  return [ref, squashed];
}
