import { useEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

type SlidingHighlightProps = {
  /** Selected item of an equally wide row; nothing is drawn below zero. */
  index: number;
  count: number;
  /** Padding of the row and gap between its items, in px. */
  inset: number;
  gap?: number;
  /** Position while a finger drags it, in px from the first item; it follows at once. */
  offsetPx?: number | null;
  className: string;
};

/**
 * The one highlight of the tab bar, sliding to the selected tab (ported
 * from the VMS mobile reference): only `transform` animates, so mounting
 * the screen does not make it jump; a slight stretch along the way. Key it
 * by the set of tabs so a new set appears in place instead of sliding.
 */
export function SlidingHighlight({
  index,
  count,
  inset,
  gap = 0,
  offsetPx = null,
  className,
}: SlidingHighlightProps) {
  const pillRef = useRef<HTMLSpanElement>(null);
  const shownIndex = useRef(index);

  useEffect(() => {
    const moved =
      shownIndex.current !== index && shownIndex.current >= 0 && index >= 0;
    shownIndex.current = index;
    if (
      !moved ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    pillRef.current?.animate?.(
      [
        { transform: 'scale(1)' },
        { transform: 'scale(1.14, 0.94)' },
        { transform: 'scale(1)' },
      ],
      { duration: 280, easing: 'ease-in-out' },
    );
  }, [index]);

  if (index < 0 || count < 1) return null;

  return (
    <span
      aria-hidden="true"
      data-sliding-highlight=""
      className={cn(
        'pointer-events-none absolute',
        offsetPx === null &&
          'transition-transform duration-[280ms] ease-[cubic-bezier(0.34,1.2,0.64,1)] motion-reduce:transition-none',
      )}
      style={{
        top: inset,
        bottom: inset,
        left: inset,
        width: `calc((100% - ${inset * 2 + gap * (count - 1)}px) / ${count})`,
        transform:
          offsetPx === null
            ? `translateX(calc(${index} * (100% + ${gap}px)))`
            : `translateX(${offsetPx}px)`,
      }}
    >
      <span ref={pillRef} className={cn('block size-full', className)} />
    </span>
  );
}
