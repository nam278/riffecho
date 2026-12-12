/**
 * Keyboard targets that keep the arrow keys for themselves.
 *
 * The scripture reader listens for ArrowLeft/ArrowRight on the document in the
 * capture phase, so it sees the key before the focused control. It must step
 * aside for a control that uses the arrows itself: a text field moves its
 * caret, a select changes its value, and tabs, sliders and spin buttons use
 * the arrows for their own value or focus. Only controls reachable while the
 * modal reader is open are listed; the quyển selector sits behind it.
 */

/** The slice of an `Element` the check needs, so it runs without a DOM. */
export type DictationGameKeyTarget = {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
};

const NATIVE_ARROW_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const ARROW_ROLES = new Set(['tab', 'slider', 'spinbutton']);

export function dictationGameTargetOwnsArrowKeys(
  target: DictationGameKeyTarget | EventTarget | null,
): boolean {
  if (target === null || typeof target !== 'object') {
    return false;
  }
  const element = target as DictationGameKeyTarget;
  if (
    element.tagName !== undefined &&
    NATIVE_ARROW_TAGS.has(element.tagName.toUpperCase())
  ) {
    return true;
  }
  if (element.isContentEditable === true) {
    return true;
  }
  const role = element.getAttribute?.('role');
  return role !== null && role !== undefined && ARROW_ROLES.has(role);
}
