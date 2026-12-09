import type { LookupPreference } from '@/lib/lookup';
import type { PageSubtitleStyle } from '@/lib/page-subtitle-style';
import type { ThemeMode, ThemeStyle } from '@/lib/storage';
import type {
  RiffTranslationStatus,
  TranslationSource,
} from '@/lib/translation';
import type { DictationGameUnlockStatus } from '@/features/dictation-game/unlock';

/** Translation controls shared by the sidebar dialog and the popup. */
export type TranslationSettings = {
  enabled: boolean;
  source: TranslationSource;
  /** Live riff status in the panel; readiness probe in the popup. */
  status: RiffTranslationStatus;
  label: string;
  hint: string | null;
  action: 'download' | 'retry' | null;
  progress: number | null;
  preferVietnameseCaptions: boolean;
  preferAiOverOnDevice: boolean;
  setEnabled: (enabled: boolean) => void;
  setSource: (source: TranslationSource) => void;
  setPreferVietnameseCaptions: (enabled: boolean) => void;
  setPreferAiOverOnDevice: (enabled: boolean) => void;
  download: () => void;
  retry: () => void;
};

export type BtwSettings = {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  systemPrompt: string;
  setSystemPrompt: (prompt: string) => void;
  resetSystemPrompt: () => void;
};

/** Everything inside Settings, without the dialog shell. */
export type SettingsSectionsProps = {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  onThemeChange: (theme: ThemeMode) => void;
  themeStyle: ThemeStyle;
  onThemeStyleChange: (style: ThemeStyle) => void;
  autoScroll: boolean;
  onAutoScrollChange: (enabled: boolean) => void;
  /** v1.32 Tây Du Ký game layer on the Nghe chép card. */
  dictationGame: boolean;
  onDictationGameChange: (enabled: boolean) => void;
  /** v1.32 global Nghe chép tolerance for typed words past the edges. */
  dictationIgnoreEdgeExtras: boolean;
  onDictationIgnoreEdgeExtrasChange: (enabled: boolean) => void;
  /** v1.32 read-only Tàng Kinh Các entry; available while the game is off. */
  dictationGameLibrary: DictationGameLibrarySettings;
  /** v1.32.1 local demo code that opens the whole journey. */
  dictationGameUnlock: DictationGameUnlockSettings;
  pageSubtitle: boolean;
  onPageSubtitleChange: (enabled: boolean) => void;
  pageSubtitleInVideo: boolean;
  onPageSubtitleInVideoChange: (inVideo: boolean) => void;
  pageSubtitleStyle: PageSubtitleStyle;
  onPageSubtitleStyleChange: (style: PageSubtitleStyle) => void;
  translation: TranslationSettings;
  lookup: LookupPreference;
  btw: BtwSettings;
  onClearAiCache: () => Promise<void>;
};

/** Tàng Kinh Các row shared by the side panel and the toolbar popup. */
export type DictationGameLibrarySettings = {
  /** True only when the stored profile already has a page or ngộ line. */
  available: boolean;
  /** "x/9 trang · y/81 ngộ". */
  summary: string;
  /** Opens the read-only reader surface. */
  open: () => void;
};

/** The demo code field shared by the side panel and the toolbar popup. */
export type DictationGameUnlockSettings = {
  unlock: (code: string) => Promise<DictationGameUnlockStatus>;
};
