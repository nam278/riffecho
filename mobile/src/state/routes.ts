/**
 * Minimal route stack for the mobile shell (mobile spec §6.1): no URLs,
 * just the current route; the Player pushes over Home. The reader tab
 * (#218, spec §6.10) carries its home and the in-app article host.
 */
import type { PracticeMode } from '@riff/lib/modes';

import type { PlaylistNotice } from '@/state/playlist-resume';
import type { VideoSource } from '@/state/video-source';

export type PlayerRoute = {
  name: 'player';
  videoId: string;
  mode: PracticeMode;
  /** The list it was opened from; absent for any other way in. */
  source?: VideoSource;
  /** Why the source's playlist could not be loaded on the way in. */
  playlistNotice?: PlaylistNotice;
};

export type Route =
  | { name: 'home' }
  | PlayerRoute
  /** `focusCards`: back from the cards, so the tier block takes the focus. */
  | { name: 'journey'; focusCards?: boolean }
  /**
   * Tàng Kinh Các (#179): full-screen, reachable even with the game off.
   * `returnTo` is carried through from the settings it was opened from.
   */
  | {
      name: 'library';
      from: 'journey' | 'settings';
      cardsOf?: number;
      returnTo?: PlayerRoute;
    }
  /** `returnTo`: the Mẫu câu tab that sent the learner to its settings. */
  | { name: 'settings'; tab?: string; returnTo?: PlayerRoute }
  /** Trình duyệt dịch home (#218): address entry for the in-app reader. */
  | { name: 'reader' }
  /** Article host (#218): the original page in the second native WebView. */
  | { name: 'article'; url: string };

export type TabId = 'home' | 'journey' | 'reader' | 'settings';

export const MODE_LABELS: Record<PracticeMode, string> = {
  watch: 'Xem',
  dictation: 'Nghe chép',
  practice: 'Luyện',
  phrases: 'Mẫu câu',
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

/** Root route for a bottom tab; nested screens push their own routes. */
export function routeForTab(tab: TabId): Route {
  switch (tab) {
    case 'journey':
      return { name: 'journey' };
    case 'reader':
      return { name: 'reader' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

/** The screen behind a pushed route; null on a root tab (swipe/back history handles those). */
export function parentRoute(route: Route): Route | null {
  switch (route.name) {
    case 'player':
      return { name: 'home' };
    case 'library':
      if (route.from === 'settings') {
        // Back on the tab that links to the library, not at the lesson group.
        return route.returnTo === undefined
          ? { name: 'settings' }
          : { name: 'settings', tab: 'general', returnTo: route.returnTo };
      }
      return route.cardsOf === undefined
        ? { name: 'journey' }
        : { name: 'journey', focusCards: true };
    case 'article':
      return { name: 'reader' };
    case 'settings':
      return route.returnTo ?? null;
    default:
      return null;
  }
}
