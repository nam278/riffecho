/**
 * Brings the current row of a list into view inside its own scroller, below
 * whatever is stuck over its top. A row already in view stays where it is.
 */
const GAP = 8;

export function scrollToCurrentRow(list: HTMLElement): void {
  const row = list.querySelector('[aria-current="true"]')?.closest('li');
  const scroller = list.closest<HTMLElement>('main, [data-sheet-body]');
  if (!row || !scroller) return;
  const view = scroller.getBoundingClientRect();
  const stuck = list.querySelector('[data-resume]');
  const top = view.top + (stuck?.getBoundingClientRect().height ?? 0);
  const inset = parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
  const box = row.getBoundingClientRect();
  if (box.top >= top && box.bottom <= view.bottom - inset) return;
  scroller.scrollTop += box.top - top - GAP;
}
