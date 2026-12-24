import { describe, expect, it } from 'vitest';

import {
  parentRoute,
  routeForTab,
  tabForRoute,
  visibleTabs,
} from '@/state/routes';

describe('visibleTabs', () => {
  it('shows Journey while the dictation game is on', () => {
    expect(visibleTabs(true)).toEqual(['home', 'journey', 'reader', 'settings']);
  });

  it('hides Journey when the dictation game is off', () => {
    expect(visibleTabs(false)).toEqual(['home', 'reader', 'settings']);
  });

  it('always shows the Trình duyệt dịch tab (#218)', () => {
    expect(visibleTabs(true)).toContain('reader');
    expect(visibleTabs(false)).toContain('reader');
  });
});

describe('tabForRoute', () => {
  it('maps the player route to the Học tab', () => {
    expect(tabForRoute({ name: 'player', videoId: 'aaaaaaaaaaa', mode: 'watch' })).toBe(
      'home',
    );
  });

  it('maps each tab route to itself', () => {
    expect(tabForRoute({ name: 'home' })).toBe('home');
    expect(tabForRoute({ name: 'journey' })).toBe('journey');
    expect(tabForRoute({ name: 'settings', openAtLesson: true })).toBe(
      'settings',
    );
  });

  it('maps the reader routes to the Trình duyệt dịch tab (#218)', () => {
    expect(tabForRoute({ name: 'reader' })).toBe('reader');
    expect(
      tabForRoute({ name: 'article', url: 'https://www.voanews.com/a/1' }),
    ).toBe('reader');
  });

  it('maps the library route back to its origin tab (#179)', () => {
    expect(tabForRoute({ name: 'library', from: 'journey' })).toBe('journey');
    expect(tabForRoute({ name: 'library', from: 'settings' })).toBe(
      'settings',
    );
  });
});

describe('routeForTab', () => {
  it('maps each bottom tab to its root route', () => {
    expect(routeForTab('home')).toEqual({ name: 'home' });
    expect(routeForTab('journey')).toEqual({ name: 'journey' });
    expect(routeForTab('reader')).toEqual({ name: 'reader' });
    expect(routeForTab('settings')).toEqual({ name: 'settings' });
  });
});

describe('parentRoute', () => {
  it('goes back from pushed screens to their root tab', () => {
    expect(parentRoute({ name: 'home' })).toBeNull();
    expect(parentRoute({ name: 'settings' })).toBeNull();
    expect(parentRoute({ name: 'player', videoId: 'a', mode: 'watch' })).toEqual({
      name: 'home',
    });
    expect(parentRoute({ name: 'library', from: 'journey' })).toEqual({
      name: 'journey',
    });
    expect(parentRoute({ name: 'library', from: 'settings' })).toEqual({
      name: 'settings',
    });
    // Back from the cards returns the focus to the block that opened them.
    expect(
      parentRoute({ name: 'library', from: 'journey', cardsOf: 2 }),
    ).toEqual({ name: 'journey', focusCards: true });
    // Cài đặt opened from a Mẫu câu tab leads back to that video.
    const player = { name: 'player', videoId: 'a', mode: 'phrases' } as const;
    expect(parentRoute({ name: 'settings', returnTo: player })).toEqual(player);
    expect(
      parentRoute({ name: 'library', from: 'settings', returnTo: player }),
    ).toEqual({ name: 'settings', returnTo: player });
    expect(
      parentRoute({ name: 'article', url: 'https://www.voanews.com/a/1' }),
    ).toEqual({ name: 'reader' });
  });
});
