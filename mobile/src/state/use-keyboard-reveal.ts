/**
 * Keeps the row under a text field above the on-screen keyboard. The
 * keyboard shrinks the visual viewport only, and the WebView pans just far
 * enough to show the caret, which leaves the buttons half covered. While the
 * field has focus the row is scrolled into view whenever the keyboard or the
 * text (a wrapped line pushes the row down) leaves it under the edge.
 */
import { useEffect, useRef, type RefObject } from 'react';

export function useKeyboardReveal(
  fieldRef: RefObject<HTMLElement | null>,
  rowRef: RefObject<HTMLElement | null>,
  text: string,
): void {
  const revealRef = useRef(() => undefined as void);
  revealRef.current = () => {
    const field = fieldRef.current;
    const row = rowRef.current;
    if (field === null || row === null || document.activeElement !== field) {
      return;
    }
    const viewport = window.visualViewport;
    const edge = viewport
      ? viewport.offsetTop + viewport.height
      : window.innerHeight;
    if (row.getBoundingClientRect().bottom > edge) {
      row.scrollIntoView({ block: 'end' });
    }
  };

  useEffect(() => {
    let frame = 0;
    const later = (): void => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => revealRef.current());
    };
    const field = fieldRef.current;
    const viewport = window.visualViewport;
    field?.addEventListener('focus', later);
    viewport?.addEventListener('resize', later);
    return () => {
      window.cancelAnimationFrame(frame);
      field?.removeEventListener('focus', later);
      viewport?.removeEventListener('resize', later);
    };
  }, [fieldRef]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => revealRef.current());
    return () => window.cancelAnimationFrame(frame);
  }, [text]);
}
