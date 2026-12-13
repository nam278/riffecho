import { describe, expect, it } from 'vitest';

import { tabForRoute, visibleTabs } from '@/state/routes';

describe('visibleTabs', () => {
  it('shows Journey while the dictation game is on', () => {
    expect(visibleTabs(true)).toEqual(['home', 'journey', 'settings']);
  });

  it('hides Journey when the dictation game is off', () => {
    expect(visibleTabs(false)).toEqual(['home', 'settings']);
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
    expect(tabForRoute({ name: 'settings', tab: 'ai' })).toBe('settings');
  });

  it('maps the library route back to its origin tab (#179)', () => {
    expect(tabForRoute({ name: 'library', from: 'journey' })).toBe('journey');
    expect(tabForRoute({ name: 'library', from: 'settings' })).toBe(
      'settings',
    );
  });
});
