/**
 * Writes `text` to the clipboard from a tap, and never reads it.
 *
 * `navigator.clipboard` first. Where it is missing or refused (the in-page
 * panel is a cross-origin iframe without `clipboard-write`) a hidden textarea
 * takes `execCommand('copy')`, which the same tap still allows. It goes next
 * to `near`, so a dialog's focus trap lets it have the focus.
 */
export async function copyText(
  text: string,
  near: HTMLElement,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithTextarea(text, near);
  }
}

function copyWithTextarea(text: string, near: HTMLElement): boolean {
  const selection = document.getSelection();
  const ranges = Array.from({ length: selection?.rangeCount ?? 0 }, (_, index) =>
    selection!.getRangeAt(index).cloneRange(),
  );
  const focused = document.activeElement as HTMLElement | null;

  const area = document.createElement('textarea');
  area.value = text;
  // Read-only so no phone opens its keyboard for it.
  area.readOnly = true;
  area.tabIndex = -1;
  area.setAttribute('aria-hidden', 'true');
  area.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
  (near.parentElement ?? document.body).append(area);

  try {
    area.focus({ preventScroll: true });
    area.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
    focused?.focus({ preventScroll: true });
    selection?.removeAllRanges();
    for (const range of ranges) selection?.addRange(range);
  }
}
