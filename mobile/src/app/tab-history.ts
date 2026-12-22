/** The tabs the user came from, for back and for dragging between neighbours. */
import type { SwipeDirection } from '@/app/swipe';
import type { TabId } from '@/state/routes';

/**
 * Each tab at most once, the most recent last; the open one is not part of
 * it, nor is one left because it is no longer visible.
 */
export function visitTab(
  trail: readonly TabId[],
  from: TabId,
  to: TabId,
  permitted: readonly TabId[],
): TabId[] {
  const others = trail.filter((tab) => tab !== from && tab !== to);
  return permitted.includes(from) ? [...others, from] : others;
}

/** The last visited tab still visible, and what is left behind it; null when there is none. */
export function previousTab(
  trail: readonly TabId[],
  permitted: readonly TabId[],
): { tab: TabId; trail: TabId[] } | null {
  const kept = trail.filter((tab) => permitted.includes(tab));
  const tab = kept.pop();
  return tab === undefined ? null : { tab, trail: kept };
}

export function neighbourTab(
  tabs: readonly TabId[],
  active: TabId,
  step: 1 | -1,
): TabId | null {
  const index = tabs.indexOf(active);
  return index < 0 ? null : (tabs[index + step] ?? null);
}

/** What a sideways drag of a tab's content does: back, another tab, resist at the end of the row, or nothing. */
export function planSwipe({
  direction,
  hasLayers,
  fromBackEdge,
  tabs,
  active,
  trail,
}: {
  direction: SwipeDirection;
  /** A pushed screen (Player, Library, Article) is open over the root tab. */
  hasLayers: boolean;
  fromBackEdge: boolean;
  tabs: readonly TabId[];
  active: TabId;
  trail: readonly TabId[];
}): 'back' | 'resist' | { tab: TabId } | null {
  if (hasLayers) {
    return direction === 'right' ? 'back' : null;
  }
  if (
    direction === 'right' &&
    fromBackEdge &&
    previousTab(trail, tabs) !== null
  ) {
    return 'back';
  }
  const tab = neighbourTab(tabs, active, direction === 'left' ? 1 : -1);
  return tab === null ? 'resist' : { tab };
}
