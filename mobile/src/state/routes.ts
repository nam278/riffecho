/**
 * Minimal route stack for the mobile shell (mobile spec §6.1): no URLs,
 * just the current route; the Player pushes over Home.
 */
import type { PracticeMode } from '@riff/lib/modes';

export type Route =
  | { name: 'home' }
  | { name: 'player'; videoId: string; mode: PracticeMode }
  | { name: 'journey' }
  /** Tàng Kinh Các (#179): full-screen, reachable even with the game off. */
  | { name: 'library'; from: 'journey' | 'settings' }
  | { name: 'settings'; tab?: string };

export type TabId = 'home' | 'journey' | 'settings';

export const MODE_LABELS: Record<PracticeMode, string> = {
  watch: 'Xem',
  dictation: 'Nghe chép',
  practice: 'Luyện',
};

export function modeLabel(mode: PracticeMode): string {
  return MODE_LABELS[mode];
}

/** Hành trình hides while the dictation game is off (spec §6.1). */
export function visibleTabs(dictationGame: boolean): TabId[] {
  return dictationGame
    ? ['home', 'journey', 'settings']
    : ['home', 'settings'];
}

/** The Player belongs to the Học tab stack. */
export function tabForRoute(route: Route): TabId {
  switch (route.name) {
    case 'journey':
      return 'journey';
    case 'library':
      return route.from;
    case 'settings':
      return 'settings';
    default:
      return 'home';
  }
}
