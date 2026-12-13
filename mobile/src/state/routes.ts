/**
 * Minimal route stack for the mobile shell (mobile spec §6.1): no URLs,
 * just the current route; the Player pushes over Home. The reader tab
 * (#218, spec §6.10) carries its home and the in-app article host.
 */
import type { PracticeMode } from '@riff/lib/modes';

export type Route =
  | { name: 'home' }
  | { name: 'player'; videoId: string; mode: PracticeMode }
  | { name: 'journey' }
  /** Tàng Kinh Các (#179): full-screen, reachable even with the game off. */
  | { name: 'library'; from: 'journey' | 'settings' }
  | { name: 'settings'; tab?: string }
  /** Trình duyệt dịch home (#218): address entry for the in-app reader. */
  | { name: 'reader' }
  /** Article host (#218): the original page in the second native WebView. */
  | { name: 'article'; url: string };

export type TabId = 'home' | 'journey' | 'reader' | 'settings';

export const MODE_LABELS: Record<PracticeMode, string> = {
  watch: 'Xem',
  dictation: 'Nghe chép',
  practice: 'Luyện',
};

export function modeLabel(mode: PracticeMode): string {
  return MODE_LABELS[mode];
}

/**
 * Hành trình hides while the dictation game is off (spec §6.1); the
 * Trình duyệt dịch tab is always visible (#218).
 */
export function visibleTabs(dictationGame: boolean): TabId[] {
  return dictationGame
    ? ['home', 'journey', 'reader', 'settings']
    : ['home', 'reader', 'settings'];
}

/** The Player belongs to the Học tab stack; the article host to the reader. */
export function tabForRoute(route: Route): TabId {
  switch (route.name) {
    case 'journey':
      return 'journey';
    case 'library':
      return route.from;
    case 'settings':
      return 'settings';
    case 'reader':
    case 'article':
      return 'reader';
    default:
      return 'home';
  }
}
