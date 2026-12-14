import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS_TAB,
  SETTINGS_TABS,
  isSettingsTab,
} from '@/features/settings/tabs';

describe('settings tabs', () => {
  it('keeps the five Vietnamese tabs in order with Nghe & Nói before AI', () => {
    expect(SETTINGS_TABS.map((tab) => tab.value)).toEqual([
      'general',
      'translation',
      'subtitle',
      'speaking',
      'ai',
    ]);
    expect(SETTINGS_TABS.map((tab) => tab.label)).toEqual([
      'Thiết lập chung',
      'Dịch',
      'Phụ đề',
      'Nghe & Nói',
      'AI',
    ]);
  });

  it('opens on the general tab', () => {
    expect(DEFAULT_SETTINGS_TAB).toBe('general');
    expect(isSettingsTab(DEFAULT_SETTINGS_TAB)).toBe(true);
    expect(isSettingsTab('speaking')).toBe(true);
    expect(isSettingsTab('appearance')).toBe(false);
  });
});
