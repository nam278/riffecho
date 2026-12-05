import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS_TAB,
  SETTINGS_TABS,
  isSettingsTab,
} from '@/features/settings/tabs';

describe('settings tabs', () => {
  it('keeps the four Vietnamese tabs in order with AI last', () => {
    expect(SETTINGS_TABS.map((tab) => tab.value)).toEqual([
      'general',
      'translation',
      'subtitle',
      'ai',
    ]);
    expect(SETTINGS_TABS.map((tab) => tab.label)).toEqual([
      'Thiết lập chung',
      'Dịch',
      'Phụ đề',
      'AI',
    ]);
  });

  it('opens on the general tab', () => {
    expect(DEFAULT_SETTINGS_TAB).toBe('general');
    expect(isSettingsTab(DEFAULT_SETTINGS_TAB)).toBe(true);
    expect(isSettingsTab('appearance')).toBe(false);
  });
});
