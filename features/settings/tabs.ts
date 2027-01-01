/**
 * Shared Settings tab order for the side panel dialog and the toolbar popup
 * (owner request 2027-01-01, synced to extension 2027-01-02): four tabs —
 * Chung, Hiển thị (Bản dịch + Phụ đề + Transcript), Luyện tập, AI. The
 * mobile app uses the same labels/order through `mobile/src/state/settings-view.ts`.
 */

export const SETTINGS_TABS = [
  { value: 'general', label: 'Chung' },
  { value: 'display', label: 'Hiển thị' },
  { value: 'speaking', label: 'Luyện tập' },
  { value: 'ai', label: 'AI' },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]['value'];

export const DEFAULT_SETTINGS_TAB: SettingsTab = 'general';

export function isSettingsTab(value: unknown): value is SettingsTab {
  return SETTINGS_TABS.some((tab) => tab.value === value);
}
