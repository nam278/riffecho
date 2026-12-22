/** Geometry of dragging the tab highlight along the tab bar. */

/** The row of equally wide tabs, in client coordinates. */
export type TabStrip = { left: number; width: number; count: number };

/** How far a finger must move sideways before a press becomes a drag. */
export const DRAG_THRESHOLD_PX = 8;

/** Releasing this far above or below the bar keeps the current tab. */
const RELEASE_MARGIN_PX = 40;

const clamp = (value: number, max: number) =>
  Math.min(Math.max(value, 0), max);

export function tabStripBounds(
  bar: { left: number; width: number },
  count: number,
  padding: number,
): TabStrip {
  return { left: bar.left + padding, width: bar.width - padding * 2, count };
}

/** Offset of the pill from the first tab when centred on the finger. */
export function dragOffset(
  clientX: number,
  { left, width, count }: TabStrip,
): number {
  const item = width / count;
  return clamp(clientX - left - item / 2, width - item);
}

export function tabIndexAt(
  clientX: number,
  { left, width, count }: TabStrip,
): number {
  return clamp(
    Math.floor((clientX - left) / (width / count)),
    count - 1,
  );
}

export function isOutsideBar(
  clientY: number,
  bar: { top: number; bottom: number },
): boolean {
  return clientY < bar.top - RELEASE_MARGIN_PX || clientY > bar.bottom + RELEASE_MARGIN_PX;
}
