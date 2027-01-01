import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS_TAB,
  SETTINGS_TABS,
  isSettingsTab,
} from '@/features/settings/tabs';

describe('settings tabs', () => {
  it('keeps the four shared Vietnamese tabs in order with Luyện tập before AI', () => {
    expect(SETTINGS_TABS.map((tab) => tab.value)).toEqual([
      'general',
      'display',
      'speaking',
      'ai',
    ]);
    expect(SETTINGS_TABS.map((tab) => tab.label)).toEqual([
      'Chung',
      'Hiển thị',
      'Luyện tập',
      'AI',
    ]);
  });

  it('opens on the general tab and rejects the old separate tabs', () => {
    expect(DEFAULT_SETTINGS_TAB).toBe('general');
    expect(isSettingsTab(DEFAULT_SETTINGS_TAB)).toBe(true);
    expect(isSettingsTab('speaking')).toBe(true);
    expect(isSettingsTab('translation')).toBe(false);
    expect(isSettingsTab('subtitle')).toBe(false);
    expect(isSettingsTab('appearance')).toBe(false);
  });
});
