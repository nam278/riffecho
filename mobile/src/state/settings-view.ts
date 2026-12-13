/**
 * Pure settings view-model (mobile spec §6.7): tab order/labels, theme and
 * skin options, effective-dark resolution, and storage-size formatting.
 * No React, no storage — unit-tested directly.
 */
import type { ThemeMode, ThemeStyle } from '@riff/lib/storage';

export type SettingsTabId = 'general' | 'translate' | 'subtitle' | 'speak' | 'ai';

export const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'general', label: 'Thiết lập chung' },
  { id: 'translate', label: 'Dịch' },
  { id: 'subtitle', label: 'Phụ đề' },
  { id: 'speak', label: 'Nói' },
  { id: 'ai', label: 'AI' },
];

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemeMode; label: string }> = [
  { value: 'light', label: 'Sáng' },
  { value: 'dark', label: 'Tối' },
  { value: 'system', label: 'Hệ thống' },
];

/** P1 ships Sổ tay + Comic; the other stored skins resolve to Sổ tay. */
export type MobileSkin = 'notebook' | 'comic';

export const SKIN_OPTIONS: ReadonlyArray<{ value: MobileSkin; label: string }> = [
  { value: 'notebook', label: 'Sổ tay' },
  { value: 'comic', label: 'Comic' },
];

export function effectiveSkin(themeStyle: ThemeStyle): MobileSkin {
  return themeStyle === 'comic' ? 'comic' : 'notebook';
}

/** Effective dark: explicit beats system; `system` follows the OS setting. */
export function resolveDark(theme: ThemeMode, systemDark: boolean): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  return systemDark;
}

/** Human storage size for the "Dung lượng đã dùng" row; null reads as '—'. */
export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb >= 100 ? Math.round(mb) : mb.toFixed(1)} MB`;
}

export const SETTINGS_TAB_PLACEHOLDERS: Record<
  Exclude<SettingsTabId, 'general'>,
  { title: string; description: string }
> = {
  translate: {
    title: 'Dịch',
    description: 'Dịch phụ đề EN–VI sẽ có ở giai đoạn tiếp theo.',
  },
  subtitle: {
    title: 'Phụ đề',
    description: 'Tuỳ chỉnh kiểu chữ phụ đề sẽ có ở giai đoạn tiếp theo.',
  },
  speak: {
    title: 'Nói',
    description: 'Giọng đọc và Máy nghe sẽ có ở giai đoạn tiếp theo.',
  },
  ai: {
    title: 'AI',
    description: 'Kết nối AI (BYOK) sẽ có ở giai đoạn tiếp theo.',
  },
};
