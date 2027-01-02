import type { DeviceSpeechAvailability } from '@/lib/device-speech';
import type { LiveTranscribeModelId } from '@/lib/live-transcribe';
import type { LookupPreference } from '@/lib/lookup';
import type { PageSubtitleStyle } from '@/lib/page-subtitle-style';
import type { TranscriptStyle } from '@/lib/transcript-style';
import type { ThemeMode, ThemeStyle } from '@/lib/storage';
import type { TinyasrModelSnapshot } from '@/lib/tinyasr/core';
import type {
  RiffTranslationStatus,
  TranslationSource,
} from '@/lib/translation';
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

/**
 * v1.33 Luyện tập tab: the Máy nghe engine switch, its on-device pack and the
 * Gemini key/model. Settings probes the pack itself because the drill
 * controller reports `availability: null` while Gemini is preferred.
 */
export type SpeakingSettings = {
  /** `Ưu tiên AI`: false = on-device (Chrome or TinyASR), true = Google Gemini. */
  preferAi: boolean;
  setPreferAi: (enabled: boolean) => void;
  /** Optional TinyASR on-device engine; ignored while preferAi is on. */
  tinyasr: boolean;
  setTinyasr: (enabled: boolean) => void;
  removeTinyasr: () => void;
  /** TinyASR model cache state and explicit download action. */
  tinyasrModel: TinyasrModelSnapshot;
  downloadTinyasr: () => void;
  /** On-device English pack status; null until Settings' probe settles. */
  availability: DeviceSpeechAvailability | null;
  /** The constructor exposes the static `install()`. */
  installSupported: boolean;
  installing: boolean;
  /** The last explicit install click failed; the button stays available. */
  installFailed: boolean;
  /** True inside the in-page iframe; the pack install only works top-level. */
  inPageFrame: boolean;
  /** Side-panel handoff for the iframe; null on the top-level surfaces. */
  onOpenSidePanel: (() => void) | null;
  /** Download the English pack; must be called from the click. */
  install: () => void;
  geminiKeyConfigured: boolean;
  geminiKeyReadFailed: boolean;
  /** Stored live model, resolved to a documented Gemini Live model. */
  liveModelId: LiveTranscribeModelId;
  chooseLiveModel: (modelId: string) => void;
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
  pageSubtitle: boolean;
  onPageSubtitleChange: (enabled: boolean) => void;
  pageSubtitleInVideo: boolean;
  onPageSubtitleInVideoChange: (inVideo: boolean) => void;
  pageSubtitleStyle: PageSubtitleStyle;
  onPageSubtitleStyleChange: (style: PageSubtitleStyle) => void;
  /** Recovery toggle for the external-subtitle floating button (#287). */
  externalSubtitle: boolean;
  onExternalSubtitleChange: (enabled: boolean) => void;
  transcriptStyle: TranscriptStyle;
  onTranscriptStyleChange: (style: TranscriptStyle) => void;
  translation: TranslationSettings;
  lookup: LookupPreference;
  btw: BtwSettings;
  /** v1.33 Luyện tập tab; the only place Máy nghe is configured. */
  speaking: SpeakingSettings;
  onClearAiCache: () => Promise<void>;
};

/** Tàng Kinh Các row shared by the side panel and the toolbar popup. */
export type DictationGameLibrarySettings = {
  /** True only when the stored profile already has a page or ngộ line. */
  available: boolean;
  /** "x/N trang · y/M ngộ" over every shipped volume (today 27 and 243). */
  summary: string;
  /** Opens the read-only reader surface. */
  open: () => void;
};
