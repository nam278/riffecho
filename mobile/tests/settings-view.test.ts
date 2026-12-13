import { describe, expect, it } from 'vitest';

import {
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  effectiveSkin,
  formatBytes,
  resolveDark,
} from '@/state/settings-view';

describe('SETTINGS_TABS', () => {
  it('lists the five tabs in extension order', () => {
    expect(SETTINGS_TABS.map((tab) => tab.id)).toEqual([
      'general',
      'translate',
      'subtitle',
      'speak',
      'ai',
    ]);
    expect(SETTINGS_TABS.map((tab) => tab.label)).toEqual([
      'Thiết lập chung',
      'Dịch',
      'Phụ đề',
      'Nói',
      'AI',
    ]);
  });
});

describe('theme/skin options', () => {
  it('offers Sáng/Tối/Hệ thống and Sổ tay/Comic', () => {
    expect(THEME_OPTIONS.map((o) => o.label)).toEqual(['Sáng', 'Tối', 'Hệ thống']);
    expect(SKIN_OPTIONS).toEqual([
      { value: 'notebook', label: 'Sổ tay' },
      { value: 'comic', label: 'Comic' },
    ]);
  });

  it('maps comic through and every other stored skin to Sổ tay', () => {
    expect(effectiveSkin('comic')).toBe('comic');
    expect(effectiveSkin('notebook')).toBe('notebook');
    expect(effectiveSkin('studio')).toBe('notebook');
    expect(effectiveSkin('editorial')).toBe('notebook');
    expect(effectiveSkin('cassette')).toBe('notebook');
  });
});

describe('resolveDark', () => {
  it('explicit choices beat the system setting', () => {
    expect(resolveDark('dark', false)).toBe(true);
    expect(resolveDark('light', true)).toBe(false);
  });

  it('system follows the OS setting', () => {
    expect(resolveDark('system', true)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
  });
});

describe('formatBytes', () => {
  it('formats bytes/KB/MB and unknowns', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatBytes(-1)).toBe('—');
  });
});
