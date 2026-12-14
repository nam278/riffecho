/**
 * Shared Settings tab order for the side panel dialog and the toolbar popup.
 * General first, Nghe & Nói before AI; both surfaces render the same
 * `SettingsContent`.
 */

export const SETTINGS_TABS = [
  { value: 'general', label: 'Thiết lập chung' },
  { value: 'translation', label: 'Dịch' },
  { value: 'subtitle', label: 'Phụ đề' },
  { value: 'speaking', label: 'Nghe & Nói' },
  { value: 'ai', label: 'AI' },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]['value'];

export const DEFAULT_SETTINGS_TAB: SettingsTab = 'general';

export function isSettingsTab(value: unknown): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.value === value);
}
