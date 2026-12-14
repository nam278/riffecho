/**
 * Trailing-click swallow for tap-to-lookup on the watch screens.
 *
 * A tap on a transcript word opens the lookup sheet from `pointerup`,
 * but the browser still dispatches the compatibility `click` for that
 * same tap right afterwards. If React has already mounted the sheet
 * by the time the click's hit test runs, the click lands on whatever
 * now sits at the tapped point — the sheet backdrop (upper screen)
 * or its ✕ button — and closes the sheet it just opened: a visible
 * flash open-then-shut, especially on words tapped high on screen.
 *
 * Arming this right before the sheet opens eats exactly that one
 * trailing click when (and only when) it lands on the sheet scrim
 * (`[data-lookup-backdrop]` / `[data-lookup-close]` in LookupSheet).
 * Any other first click disarms without swallowing, and the guard
 * expires on its own so a deliberate scrim tap shortly after is
 * never stuck. Returns a disarm function for effect cleanup.
 */

/** How long the trailing compatibility click may still arrive. */
export const TRAILING_CLICK_SWALLOW_MS = 700;

export function armSheetScrimClickSwallow(): () => void {
  let done = false;
  const disarm = (): void => {
    if (done) return;
    done = true;
    window.removeEventListener('click', onClick, true);
    window.clearTimeout(timer);
  };
  const onClick = (event: MouseEvent): void => {
    const target = event.target;
    const onScrim =
      target instanceof Element &&
      target.closest('[data-lookup-backdrop],[data-lookup-close]') !== null;
    disarm();
    if (!onScrim) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };
  const timer = window.setTimeout(disarm, TRAILING_CLICK_SWALLOW_MS);
  window.addEventListener('click', onClick, true);
  return disarm;
}
