/**
 * Holds a full-screen layer to the part of the screen that can be seen. The
 * iOS keyboard shrinks and pans the visual viewport only, so a `fixed
 * inset-0` sheet would keep the whole height and leave through the top. Where
 * the keyboard resizes the layout itself (Android) nothing is written.
 */
import { useLayoutEffect, type RefObject } from 'react';

export function useVisibleViewport(
  layerRef: RefObject<HTMLElement | null>,
  /** True while the layer must stay as it is: it is on its way out. */
  isHeld: () => boolean,
): void {
  useLayoutEffect(() => {
    const layer = layerRef.current;
    const viewport = window.visualViewport;
    if (layer === null || !viewport) return;

    const follow = () => {
      if (isHeld()) return;
      const full = document.documentElement.clientHeight;
      // A pinched zoom shrinks it too; that is the learner looking closer.
      const covered =
        (viewport.scale ?? 1) <= 1.01 &&
        (viewport.offsetTop > 0.5 || viewport.height < full - 1);
      layer.style.top = covered ? `${viewport.offsetTop}px` : '';
      layer.style.bottom = covered ? 'auto' : '';
      layer.style.height = covered ? `${viewport.height}px` : '';
    };

    follow();
    viewport.addEventListener('resize', follow);
    viewport.addEventListener('scroll', follow);
    return () => {
      viewport.removeEventListener('resize', follow);
      viewport.removeEventListener('scroll', follow);
    };
  }, [layerRef]);
}
