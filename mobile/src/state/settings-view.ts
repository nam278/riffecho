/**
 * Pure settings view-model (mobile spec §6.7): tab order/labels, theme and
 * skin options, effective-dark resolution, and storage-size formatting.
 * No React, no storage — unit-tested directly.
 */
import type { ThemeMode, ThemeStyle } from '@riff/lib/storage';
import {
  resolveTheme,
  THEME_STYLE_ORDER,
  themeLabel,
  themeStyleLabel,
} from '@riff/lib/theme';

// Phụ đề tab restored on mobile (owner request 2026-12-15, replacing the
// 2026-12-13 removal): mobile has the in-video subtitle overlay only, so
// this tab styles that surface with the extension's shared style fields.
export type SettingsTabId =
  | 'general'
  | 'translate'
  | 'subtitle'
  | 'speak'
  | 'ai';

export const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTabId; label: string }> = [
  { id: 'general', label: 'Thiết lập chung' },
  { id: 'translate', label: 'Dịch' },
  { id: 'subtitle', label: 'Phụ đề' },
  { id: 'speak', label: 'Nghe & Nói' },
  { id: 'ai', label: 'AI' },
];

export const THEME_OPTIONS: ReadonlyArray<{ value: ThemeMode; label: string }> = (
  ['light', 'dark', 'system'] as const
).map((value) => ({ value, label: themeLabel(value) }));

/**
 * All five extension skins, extension order (`THEME_STYLE_ORDER` in
 * `lib/theme.ts`): Sổ tay is the default/first skin, Comic the original.
 * Stored values are used as-is — the mobile token blocks mirror the
 * extension's `[data-theme-style]` sets one-to-one.
 */
export const SKIN_OPTIONS: ReadonlyArray<{ value: ThemeStyle; label: string }> =
  THEME_STYLE_ORDER.map((value) => ({
    value,
    label: themeStyleLabel(value),
  }));

/** Effective dark via the shared `resolveTheme` (explicit beats system). */
export function resolveDark(theme: ThemeMode, systemDark: boolean): boolean {
  return resolveTheme(theme, systemDark) === 'dark';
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

