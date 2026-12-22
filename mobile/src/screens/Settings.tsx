/**
 * Settings (mobile spec §6.7): five tabs in extension order — Thiết lập
 * chung, Dịch, Phụ đề, Nghe & Nói, AI. Phụ đề (owner request
 * 2026-12-15) styles mobile's in-video subtitle overlay with the same
 * style fields as the extension; there is no under-player row or
 * placement toggle on mobile. Thiết lập chung owns the P1 core — theme,
 * all five extension skins, auto-scroll, opt-in **Phát nền ở Xem**
 * (mobile spec §8.8), game toggle, edge-extras tolerance, storage usage +
 * two-step wipe. Nói owns the Máy nghe engine
 * core (#173): Ưu tiên AI switch, OS STT status, Gemini key status + live
 * model, mic permission status, and the Google TTS pronunciation group
 * (#226, moved here from the AI tab). Dịch owns the EN–VI translation
 * settings (#181 YouTube, #182 AI branch). AI owns the BYOK provider
 * config (#182): provider, key (Keychain/Keystore), model, effort,
 * manual endpoint, and the AI translation cache clear.
 */
import { useEffect, useState } from 'react';

import {
  BookOpenText,
  ChevronRight,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
} from 'lucide-react';

import {
  AI_PROVIDERS,
  aiFailureKind,
  GEMINI_TTS_MODEL_ID,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  getAiProvider,
  listModels,
  MANUAL_AI_PROVIDER,
  manualAiModel,
  normalizeManualBaseUrl,
  resolveAiProvider,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
  type AiFailureKind,
  type AiModel,
  type ManualEndpointError,
} from '@riff/lib/ai';
import {
  LIVE_TRANSCRIBE_MODELS,
  resolveLiveTranscriptionModel,
} from '@riff/lib/live-transcribe';
import type { MicPermissionState } from '@riff/lib/recorder';
import type {
  RiffStorage,
  Settings,
  ThemeMode,
  ThemeStyle,
} from '@riff/lib/storage';

import { PreferenceToggle } from '@/screens/PreferenceToggle';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import { Separator } from '@riff/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@riff/components/ui/select';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@riff/components/ui/tabs';
import {
  ToggleGroup,
  ToggleGroupItem,
} from '@riff/components/ui/toggle-group';
import { requestBackgroundAudioNotificationPermission } from '@/platform/background-audio';
import {
  probeGeminiKey,
  type GeminiKeyProbe,
} from '@/platform/gemini-live';
import { nativeFetch } from '@/platform/native-http';
import { clearViTranslationCaches } from '@/platform/vi-translation';
import { checkMicPermission } from '@/platform/mic-permission';
import {
  osSpeechAvailability,
  type SpeechAvailability,
} from '@/platform/speech-engine';
import { createDefaultDictationGameProfile } from '@riff/lib/dictation-game';

import { clearAllLocalData } from '@/state/library';
import {
  DICTATION_GAME_LIBRARY_SETTINGS_HINT,
  DICTATION_GAME_LIBRARY_TITLE,
  dictationGameLibraryHasContent,
  dictationGameLibrarySummary,
} from '@/state/library-view';
import { BtwPromptField } from '@/screens/BtwPromptField';
import { PageSubtitleSettings } from '@/screens/PageSubtitleSettings';
import { ResetJourney } from '@/screens/ResetJourney';
import {
  geminiKeyStatusView,
  micPermissionView,
  osSpeechStatusView,
  PREFER_AI_HINT,
  SPEAKING_FOOTER_HINT,
} from '@/state/speaking-view';
import {
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  formatBytes,
  resolveDark,
  type SettingsTabId,
} from '@/state/settings-view';
import {
  aiFailureCopy,
  aiTranslationFailureCopy,
} from '@/state/ai-translation';
import { resetAiTranslationCacheMemory } from '@/state/ai-translation-cache';
import { clearSentenceExplanationCache } from '@/state/article-explain';
import {
  aiModelPrice,
  aiSettingsView,
  effortLabel,
  manualEndpointErrorCopy,
  pickEffortFor,
  resolveAiSelection,
} from '@/state/ai-settings-view';
import {
  MOBILE_TRANSLATION_ENABLED_HINT,
  MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT,
  MOBILE_TRANSLATION_PREFER_AI_HINT,
  MOBILE_TRANSLATION_PREFER_VI_HINT,
  MOBILE_TRANSLATION_SETTINGS_CLEARED_LINE,
  MOBILE_TRANSLATION_YOUTUBE_READY_HINT,
  resolveMobileTranslation,
  TRANSLATION_SOURCE_OPTIONS_MOBILE,
} from '@/state/translation-view';

type SettingsScreenProps = {
  storage: RiffStorage;
  onAppearanceChange?: (theme: ThemeMode, skin: ThemeStyle) => void;
  onGameChange?: (enabled: boolean) => void;
  onDataCleared?: () => void;
  /** Open Tàng Kinh Các (#179) — works with the game off too. */
  onOpenLibrary?: () => void;
  /** Xoá hành trình (#179): fresh game profile through the shell hook; resolves true only when persisted (#185 review). */
  onResetGame?: () => Promise<boolean>;
};

export function SettingsScreen({
  storage,
  onAppearanceChange,
  onGameChange,
  onDataCleared,
  onOpenLibrary,
  onResetGame,
}: SettingsScreenProps) {
  const [tab, setTab] = useState<SettingsTabId>('general');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState<0 | 1>(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  // Stored game collections for the Tàng Kinh Các row (#179). Read directly
  // (like the extension) so the row works while the game is off.
  const [gameCollections, setGameCollections] = useState<{
    scriptures: readonly string[];
    ngos: readonly string[];
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await storage.getDictationGame().catch(() => null);
      if (cancelled) return;
      setGameCollections(
        stored === null
          ? { scriptures: [], ngos: [] }
          : {
              scriptures: stored.journey.scriptures,
              ngos: stored.journey.ngos,
            },
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [loadNonce, storage]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [index, bytes] = await Promise.all([
        storage.getIndex().catch(() => null),
        storage.getBytesInUse().catch(() => null),
      ]);
      if (cancelled) return;
      if (index !== null) {
        setSettings(index.settings);
        // Resync the shell to stored truth — matters after a retry that
        // follows a failed rollback (see patchSettings catch below).
        onAppearanceChange?.(index.settings.theme, index.settings.themeStyle);
        onGameChange?.(index.settings.dictationGame);
        setLoadFailed(false);
      } else {
        setLoadFailed(true);
      }
      setUsedBytes(bytes);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadNonce, storage]);

  const patchSettings = (patch: Partial<Settings>) => {
    if (settings === null) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    setError(null);
    if (patch.theme !== undefined || patch.themeStyle !== undefined) {
      onAppearanceChange?.(next.theme, next.themeStyle);
    }
    if (patch.dictationGame !== undefined) {
      onGameChange?.(patch.dictationGame);
    }
    void storage.updateSettings(patch).catch(async () => {
      setError('Không lưu được cài đặt. Thử lại sau ít phút.');
      // Roll the optimistic state (and shell callbacks) back to stored truth.
      const index = await storage.getIndex().catch(() => null);
      if (index !== null) {
        setSettings(index.settings);
        onAppearanceChange?.(index.settings.theme, index.settings.themeStyle);
        onGameChange?.(index.settings.dictationGame);
      } else {
        // Rollback read failed too: restore the shell callbacks to the
        // pre-patch values, then drop to the load-failed/retry path instead
        // of leaving optimistic state diverged behind the error.
        if (patch.theme !== undefined || patch.themeStyle !== undefined) {
          onAppearanceChange?.(settings.theme, settings.themeStyle);
        }
        if (patch.dictationGame !== undefined) {
          onGameChange?.(settings.dictationGame);
        }
        setSettings(null);
        setLoadFailed(true);
      }
    });
  };

  const wipeAll = async () => {
    try {
      await clearAllLocalData();
      const index = await storage.getIndex().catch(() => null);
      if (index !== null) setSettings(index.settings);
      setUsedBytes(await storage.getBytesInUse().catch(() => null));
      setConfirmStep(0);
      onDataCleared?.();
    } catch {
      setError('Không xoá được dữ liệu. Thử lại sau ít phút.');
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        onValueChange={(value) => {
          if (typeof value === 'string') {
            setTab(value as SettingsTabId);
          }
        }}
        value={tab}
      >
        {/* Extension SettingsContent tab strip: boxed comic-shadow list,
            equal flex-1 triggers. Mobile deltas: min-h-11 triggers (≥44pt,
            spec §10) instead of the desktop h-6, and text-sm instead of
            the desktop 11px for phone readability. */}
        <TabsList
          aria-label="Mục cài đặt"
          className="comic-shadow-sm mx-3 mt-3 flex h-auto! min-h-11 w-[calc(100%-1.5rem)] min-w-0 shrink-0 justify-start overflow-x-auto overscroll-x-contain rounded-lg border-2 border-foreground bg-muted/60 p-0.5 [scrollbar-width:thin]"
        >
          {SETTINGS_TABS.map((entry) => (
            <TabsTrigger
              className="min-h-11 min-w-fit flex-1 rounded-md px-1 text-sm font-black"
              key={entry.id}
              value={entry.id}
            >
              {entry.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {error !== null ? (
          <p className="px-4 pt-3 font-bold text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        <TabsContent
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
          value="general"
        >
          {settings === null ? (
            <SettingsLoadBlock
              loadFailed={loadFailed}
              onRetry={() => {
                setLoadFailed(false);
                setLoadNonce((n) => n + 1);
              }}
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              <Field label="Kiểu">
                <Segmented
                  ariaLabel="Kiểu giao diện"
                  onChange={(value) => patchSettings({ themeStyle: value })}
                  options={SKIN_OPTIONS}
                  value={settings.themeStyle}
                />
              </Field>
              <Field label="Chế độ">
                <Segmented
                  ariaLabel="Chế độ sáng tối"
                  onChange={(value) => patchSettings({ theme: value })}
                  options={THEME_OPTIONS}
                  value={settings.theme}
                />
              </Field>

              <Separator />

              <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
                <PreferenceToggle
                  checked={settings.autoScroll}
                  hint="Ở Xem, danh sách tự cuộn theo câu đang phát."
                  label="Tự cuộn transcript"
                  onChange={(checked) =>
                    patchSettings({ autoScroll: checked })
                  }
                />
              </div>

              <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
                <PreferenceToggle
                  checked={settings.pauseVideoOnLookup}
                  hint="Bấm một từ trong phụ đề/transcript để tra từ. Bật: video tự dừng khi kết quả mở, phát lại khi đóng. Tắt: không đụng trạng thái phát. Tua/Phát từng câu dùng nút Phát ở mỗi dòng."
                  label="Dừng video khi tra từ"
                  onChange={(checked) =>
                    patchSettings({ pauseVideoOnLookup: checked })
                  }
                />
              </div>

              <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
                <PreferenceToggle
                  checked={settings.backgroundAudio}
                  hint="Ở Xem, video đang phát tiếp tục ra tiếng khi ẩn app hoặc khoá máy. Luyện và Nghe chép vẫn dừng; Android hiện thông báo có nút Mở ứng dụng/Dừng."
                  label="Phát nền ở Xem"
                  onChange={(checked) => {
                    if (checked) {
                      void requestBackgroundAudioNotificationPermission();
                    }
                    patchSettings({ backgroundAudio: checked });
                  }}
                />
              </div>

              <Separator />

              <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
                <PreferenceToggle
                  checked={settings.dictationIgnoreEdgeExtras}
                  hint="Nghe chép: từ thừa ở đầu/cuối câu do âm thanh lọt sang câu bên cạnh không bị tính sai."
                  label="Bỏ qua từ thừa đầu/cuối"
                  onChange={(checked) =>
                    patchSettings({ dictationIgnoreEdgeExtras: checked })
                  }
                />
              </div>
              <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
                <PreferenceToggle
                  checked={settings.dictationGame}
                  hint="Mỗi câu chép là một kiếp nạn trên hành trình Tây Du Ký: XP, cấp, chuỗi, boss mỗi 9 kiếp nạn. Tắt để ẩn tab Hành trình; hồ sơ vẫn giữ trên máy."
                  label="Game Nghe chép"
                  onChange={(checked) =>
                    patchSettings({ dictationGame: checked })
                  }
                />
              </div>

              {onOpenLibrary !== undefined ? (
                <Button
                  className="h-auto min-h-11 w-full justify-between gap-2 px-3 py-2.5"
                  onClick={onOpenLibrary}
                  type="button"
                  variant="outline"
                >
                  <span className="flex min-w-0 items-center gap-2 text-left">
                    <BookOpenText
                      aria-hidden="true"
                      className="size-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block truncate">
                        {DICTATION_GAME_LIBRARY_TITLE}
                      </span>
                      <span className="block text-[11px] leading-snug font-bold whitespace-normal text-muted-foreground">
                        {DICTATION_GAME_LIBRARY_SETTINGS_HINT}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {gameCollections !== null &&
                    dictationGameLibraryHasContent(
                      gameCollections.scriptures,
                      gameCollections.ngos,
                    ) ? (
                      <span
                        aria-live="polite"
                        className="text-xs font-black text-muted-foreground tabular-nums"
                      >
                        {dictationGameLibrarySummary(
                          gameCollections.scriptures,
                          gameCollections.ngos,
                        )}
                      </span>
                    ) : null}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground"
                    />
                  </span>
                </Button>
              ) : null}

              {onResetGame !== undefined ? (
                <ResetJourney
                  onReset={async () => {
                    const persisted = await onResetGame();
                    if (persisted) {
                      const fresh = createDefaultDictationGameProfile(0);
                      setGameCollections({
                        scriptures: fresh.journey.scriptures,
                        ngos: fresh.journey.ngos,
                      });
                    }
                    return persisted;
                  }}
                />
              ) : null}

              <Separator />

              <section>
                <h2 className="mb-2 text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
                  Dữ liệu trên máy
                </h2>
                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <span className="font-bold">Dung lượng đã dùng</span>
                  <span className="font-black tabular-nums">
                    {formatBytes(usedBytes)}
                  </span>
                </div>
                {confirmStep === 0 ? (
                  <Button
                    className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
                    onClick={() => setConfirmStep(1)}
                    type="button"
                    variant="ghost"
                  >
                    Xoá toàn bộ dữ liệu
                  </Button>
                ) : (
                  <div className="flex flex-col gap-2" role="alert">
                    <p className="text-sm leading-snug font-bold">
                      Xoá hết video, tiến độ, cài đặt và trò chơi trên máy này?
                      Thao tác này không thể hoàn tác.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        className="min-h-11 flex-1 px-3"
                        onClick={() => void wipeAll()}
                        type="button"
                        variant="destructive"
                      >
                        Xoá vĩnh viễn
                      </Button>
                      <Button
                        className="min-h-11 flex-1 px-3"
                        onClick={() => setConfirmStep(0)}
                        type="button"
                        variant="outline"
                      >
                        Huỷ
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}
        </TabsContent>

        {SETTINGS_TABS.filter((entry) => entry.id !== 'general').map(
          (entry) =>
            entry.id === 'speak' ? (
              <TabsContent
                className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
                key={entry.id}
                value="speak"
              >
                {settings === null ? (
                  <SettingsLoadBlock
                    loadFailed={loadFailed}
                    onRetry={() => {
                      setLoadFailed(false);
                      setLoadNonce((n) => n + 1);
                    }}
                  />
                ) : (
                  <SpeakingSection
                    onOpenAiTab={() => setTab('ai')}
                    onPatch={patchSettings}
                    settings={settings}
                    storage={storage}
                  />
                )}
              </TabsContent>
            ) : entry.id === 'subtitle' ? (
              <TabsContent
                className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
                key={entry.id}
                value="subtitle"
              >
                {settings === null ? (
                  <SettingsLoadBlock
                    loadFailed={loadFailed}
                    onRetry={() => {
                      setLoadFailed(false);
                      setLoadNonce((n) => n + 1);
                    }}
                  />
                ) : (
                  <PageSubtitleSettings
                    onPageSubtitleChange={(enabled) =>
                      patchSettings({ pageSubtitle: enabled })
                    }
                    onStyleChange={(style) =>
                      patchSettings({ pageSubtitleStyle: style })
                    }
                    pageSubtitle={settings.pageSubtitle}
                    style={settings.pageSubtitleStyle}
                    theme={
                      resolveDark(
                        settings.theme,
                        typeof window !== 'undefined' &&
                          window.matchMedia('(prefers-color-scheme: dark)')
                            .matches,
                      )
                        ? 'dark'
                        : 'light'
                    }
                  />
                )}
              </TabsContent>
            ) : entry.id === 'translate' ? (
              <TabsContent
                className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
                key={entry.id}
                value="translate"
              >
                {settings === null ? (
                  <SettingsLoadBlock
                    loadFailed={loadFailed}
                    onRetry={() => {
                      setLoadFailed(false);
                      setLoadNonce((n) => n + 1);
                    }}
                  />
                ) : (
                  <TranslationSection
                    onPatch={patchSettings}
                    settings={settings}
                    storage={storage}
                  />
                )}
              </TabsContent>
            ) : entry.id === 'ai' ? (
              <TabsContent
                className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
                key={entry.id}
                value="ai"
              >
                {settings === null ? (
                  <SettingsLoadBlock
                    loadFailed={loadFailed}
                    onRetry={() => {
                      setLoadFailed(false);
                      setLoadNonce((n) => n + 1);
                    }}
                  />
                ) : (
                  <AiSection
                    onPatch={patchSettings}
                    settings={settings}
                    storage={storage}
                  />
                )}
              </TabsContent>
            ) : null,
        )}
      </Tabs>
    </main>
  );
}

function SettingsLoadBlock({
  loadFailed,
  onRetry,
}: {
  loadFailed: boolean;
  onRetry: () => void;
}) {
  if (!loadFailed) {
    return (
      <p className="font-bold text-muted-foreground">Đang tải cài đặt…</p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-2" role="alert">
      <p className="font-bold text-destructive">
        Không đọc được cài đặt trên máy.
      </p>
      <Button
        className="min-h-11 px-3"
        onClick={onRetry}
        type="button"
        variant="outline"
      >
        Thử lại
      </Button>
    </div>
  );
}

/**
 * Settings → Nghe & Nói core (spec §6.7 mục 4): the **Ưu tiên AI** engine switch,
 * real OS STT status, Gemini key status + live model, mic permission
 * status. Key entry lives in the AI tab (#182 ended the P2 deviation):
 * this box only reports status and routes there. The key stays local
 * (`ai:key:gemini` in Keychain/Keystore), never logged.
 */
function SpeakingSection({
  storage,
  settings,
  onPatch,
  onOpenAiTab,
}: {
  storage: RiffStorage;
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
  onOpenAiTab: () => void;
}) {
  const [osAvailability, setOsAvailability] =
    useState<SpeechAvailability | null>(null);
  const [micState, setMicState] = useState<MicPermissionState | null>(null);
  const [keyProbe, setKeyProbe] = useState<GeminiKeyProbe | null>(null);

  useEffect(() => {
    let cancelled = false;
    void osSpeechAvailability().then((next) => {
      if (!cancelled) setOsAvailability(next);
    });
    void checkMicPermission().then((next) => {
      if (!cancelled) setMicState(next);
    });
    void probeGeminiKey(storage).then((next) => {
      if (!cancelled) setKeyProbe(next);
    });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  const deviceView = osSpeechStatusView(osAvailability);
  const keyView = geminiKeyStatusView(keyProbe);
  const micView = micPermissionView(micState);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
        <PreferenceToggle
          checked={settings.aiLivePreferAi}
          hint={PREFER_AI_HINT}
          label="Ưu tiên AI"
          onChange={(checked) => onPatch({ aiLivePreferAi: checked })}
        />
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black tracking-[0.08em] uppercase">
            Máy nghe trên máy
          </p>
          <Badge
            className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
            variant="secondary"
          >
            {deviceView.label}
          </Badge>
        </div>
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {deviceView.hint}
        </p>
        <p className="text-[10px] leading-snug font-bold">
          Ngôn ngữ: English (en-US)
        </p>
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black tracking-[0.08em] uppercase">
            Google Gemini
          </p>
          <Badge
            className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
            variant="secondary"
          >
            {keyView.label}
          </Badge>
        </div>
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {keyView.hint}
        </p>
        {keyProbe === 'missing' ? (
          <Button
            className="min-h-11 w-full px-3 text-sm"
            onClick={onOpenAiTab}
            type="button"
            variant="outline"
          >
            Thêm key trong tab AI
          </Button>
        ) : null}
        {settings.aiLivePreferAi ? (
          <Field label="Model nghe trực tiếp">
            <Select
              items={LIVE_TRANSCRIBE_MODELS.map((model) => ({
                value: model.id,
                label: model.label,
              }))}
              onValueChange={(value) => {
                if (typeof value === 'string') {
                  onPatch({
                    aiLiveModel: resolveLiveTranscriptionModel(value),
                  });
                }
              }}
              value={resolveLiveTranscriptionModel(settings.aiLiveModel)}
            >
              <SelectTrigger
                aria-label="Model nghe trực tiếp"
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LIVE_TRANSCRIBE_MODELS.map((model) => (
                  <SelectItem
                    className="min-h-11 items-start whitespace-normal"
                    key={model.id}
                    value={model.id}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{model.label}</span>
                      <span className="text-[10px] font-bold text-muted-foreground">
                        {model.hint}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black tracking-[0.08em] uppercase">
            Quyền micro
          </p>
          <Badge
            className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
            variant="secondary"
          >
            {micView.label}
          </Badge>
        </div>
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {micView.hint}
        </p>
      </div>

      <TtsSection onPatch={onPatch} settings={settings} />

      <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
        {SPEAKING_FOOTER_HINT}
      </p>
    </div>
  );
}

/**
 * Settings → Nghe & Nói: lookup pronunciation through Google Gemini TTS
 * (#183, moved here from the AI tab in #226; #232). Mirrors the Máy nghe
 * arrangement above it: an `Ưu tiên AI` toggle, with the model/voice
 * selects shown only while it is on (mobile sheet wording, ≥44pt
 * selects). The engine is fixed Gemini and never depends on the provider
 * selected in the AI tab; off, a missing key or any failure keeps the
 * on-device voice.
 */
function TtsSection({
  settings,
  onPatch,
}: {
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        Phát âm
      </span>
      <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
        <PreferenceToggle
          checked={settings.aiTtsEnabled}
          hint="Dùng cho nút loa trong sheet Tra từ, không đổi bản dịch."
          label="Ưu tiên AI"
          onChange={(checked) => onPatch({ aiTtsEnabled: checked })}
        />
      </div>
      {settings.aiTtsEnabled ? (
        <div className="flex flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
          <Field label="Model phát âm">
            <Select
              items={GEMINI_TTS_MODELS.map((model) => ({
                value: model.id,
                label: model.label,
              }))}
              onValueChange={(value) => {
                if (typeof value === 'string') {
                  onPatch({ aiTtsModel: value });
                }
              }}
              value={resolveGeminiTtsModel(settings.aiTtsModel)}
            >
              <SelectTrigger
                aria-label="Model phát âm Google Gemini"
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GEMINI_TTS_MODELS.map((model) => (
                  <SelectItem
                    className="min-h-11 items-start whitespace-normal"
                    key={model.id}
                    value={model.id}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{model.label}</span>
                      <span className="text-[10px] font-bold text-muted-foreground">
                        {model.hint}
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Mặc định: {GEMINI_TTS_MODEL_ID} · nhanh, rẻ. Chọn Flash TTS khi
              cần chất lượng cao hơn.
            </p>
          </Field>
          <Field label="Giọng đọc">
            <Select
              items={GEMINI_TTS_VOICES.map((voice) => ({
                value: voice,
                label: voice,
              }))}
              onValueChange={(value) => {
                if (typeof value === 'string') {
                  onPatch({ aiTtsVoice: value });
                }
              }}
              value={resolveGeminiTtsVoice(settings.aiTtsVoice)}
            >
              <SelectTrigger
                aria-label="Giọng đọc Google Gemini"
                className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GEMINI_TTS_VOICES.map((voice) => (
                  <SelectItem
                    className="min-h-11"
                    key={voice}
                    value={voice}
                  >
                    {voice}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Khi bật và bấm loa trong sheet Tra từ, chỉ văn bản đang tra
            được gửi tới Google Gemini để tạo âm thanh; âm thanh không
            được lưu. Tắt, thiếu key hoặc lỗi thì sheet dùng giọng trên
            máy và hiện gợi ý ngắn. Cần key Google ở trên.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Settings → Dịch (#181/#182, spec §6.7 mục 2): enable switch, source
 * picker (Tự động / YouTube / AI — never on-device; a legacy stored
 * value shows the hint and resolves as auto), the two Ưu tiên toggles
 * with the extension hints, a YouTube-ready status box, and the
 * two-step clear of the `mobile:vi:*` caches. An explicit AI source
 * without a configured provider shows the not-configured hint pointing
 * at the AI tab — never a silent fallback.
 */
function TranslationSection({
  settings,
  onPatch,
  storage,
}: {
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
  storage: RiffStorage;
}) {
  const provider = resolveAiProvider(settings);
  const providerLabel = provider.label;
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [clearStep, setClearStep] = useState<0 | 1>(0);
  const [clearBusy, setClearBusy] = useState(false);
  const [clearLine, setClearLine] = useState<string | null>(null);
  const [clearError, setClearError] = useState<string | null>(null);

  // Configured = ready to call: a stored key for preset providers, or
  // Base URL + Model ID for the manual endpoint (key optional).
  const aiConfigured =
    provider.id === MANUAL_AI_PROVIDER.id
      ? settings.aiManualBaseUrl.trim().length > 0 &&
        settings.aiModel.trim().length > 0
      : keyConfigured === true;
  const resolved = resolveMobileTranslation(settings, aiConfigured);

  useEffect(() => {
    let cancelled = false;
    void storage
      .getAiKey(settings.aiProvider)
      .then((key) => {
        if (!cancelled) setKeyConfigured(key !== null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [settings.aiProvider, storage]);

  const clearCache = async () => {
    if (clearBusy) return;
    setClearBusy(true);
    setClearLine(null);
    setClearError(null);
    try {
      await clearViTranslationCaches();
      setClearStep(0);
      setClearLine(MOBILE_TRANSLATION_SETTINGS_CLEARED_LINE);
    } catch {
      setClearError('Không xoá được cache bản dịch. Thử lại sau ít phút.');
    } finally {
      setClearBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
        <PreferenceToggle
          checked={settings.translationEnabled}
          hint={MOBILE_TRANSLATION_ENABLED_HINT}
          label="Bật bản dịch EN–VI"
          onChange={(checked) =>
            onPatch({ translationEnabled: checked })
          }
        />
      </div>

      {settings.translationEnabled ? (
        <>
          {resolved.legacyOnDevice ? (
            <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
              {MOBILE_TRANSLATION_LEGACY_ON_DEVICE_HINT}
            </p>
          ) : null}
          <Field label="Nguồn dịch">
            <Segmented
              ariaLabel="Nguồn dịch"
              onChange={(value) =>
                onPatch({ translationSource: value })
              }
              options={TRANSLATION_SOURCE_OPTIONS_MOBILE}
              value={resolved.effectiveSource}
            />
          </Field>
          {resolved.effectiveSource === 'ai' &&
          keyConfigured !== null &&
          !aiConfigured ? (
            <p
              className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground"
              role="status"
            >
              {aiTranslationFailureCopy('not-configured', providerLabel)}
            </p>
          ) : null}
          {resolved.effectiveSource === 'auto' ||
          resolved.effectiveSource === 'youtube' ? (
            <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
              <PreferenceToggle
                checked={settings.preferVietnameseCaptions}
                hint={MOBILE_TRANSLATION_PREFER_VI_HINT}
                label="Ưu tiên phụ đề VI có sẵn"
                onChange={(checked) =>
                  onPatch({ preferVietnameseCaptions: checked })
                }
              />
            </div>
          ) : null}
          {resolved.effectiveSource === 'auto' ? (
            <div className="[&_[data-slot='toggle']]:min-h-11 [&_[data-slot='toggle']]:min-w-11">
              <PreferenceToggle
                checked={settings.preferAiOverOnDevice}
                hint={MOBILE_TRANSLATION_PREFER_AI_HINT}
                label="Ưu tiên AI trong Tự động"
                onChange={(checked) =>
                  onPatch({ preferAiOverOnDevice: checked })
                }
              />
            </div>
          ) : null}
          <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black tracking-[0.08em] uppercase">
                YouTube
              </p>
              <Badge
                className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
                variant="secondary"
              >
                Sẵn sàng
              </Badge>
            </div>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              {MOBILE_TRANSLATION_YOUTUBE_READY_HINT}
            </p>
          </div>
        </>
      ) : null}

      <Separator />

      <div className="flex flex-col gap-2">
        {clearStep === 0 ? (
          <Button
            className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
            onClick={() => setClearStep(1)}
            type="button"
            variant="ghost"
          >
            Xoá cache bản dịch
          </Button>
        ) : (
          <div className="flex flex-col gap-2" role="alert">
            <p className="text-sm leading-snug font-bold">
              Xoá cache bản dịch YouTube đã lưu trên máy này? Bản dịch sẽ
              được tải lại khi bạn xem video.
            </p>
            <div className="flex gap-2">
              <Button
                className="min-h-11 flex-1 px-3"
                disabled={clearBusy}
                onClick={() => void clearCache()}
                type="button"
                variant="destructive"
              >
                Xoá cache
              </Button>
              <Button
                className="min-h-11 flex-1 px-3"
                disabled={clearBusy}
                onClick={() => setClearStep(0)}
                type="button"
                variant="outline"
              >
                Huỷ
              </Button>
            </div>
          </div>
        )}
        {clearLine !== null ? (
          <p
            className="text-xs leading-snug font-black text-primary"
            role="status"
          >
            {clearLine}
          </p>
        ) : null}
        {clearError !== null ? (
          <p
            className="text-xs leading-snug font-black text-destructive"
            role="alert"
          >
            {clearError}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Settings → AI (#182, spec §6.7 mục 5): BYOK provider config mirroring
 * the extension's AiSettingsSection — provider select, manual endpoint
 * (no browser permission step on mobile; changing the endpoint clears
 * the old manual key first), masked API key with show/hide + save +
 * delete, model catalog (static for Gemini) or free-text Model ID, the
 * effort toggle group when the model advertises efforts, and the
 * two-step AI translation cache clear, the lookup TTS section
 * (#183), and the `/btw` toggle + custom system prompt (#184). No
 * usage card on mobile. Mobile deltas: all controls ≥44pt
 * and inputs at `text-base` (16px) so iOS does not auto-zoom the page
 * on focus (the Home link input precedent).
 * The key is written only through the shared storage (Keychain/Keystore
 * behind `ai:key:*`), never logged or shown outside the masked input.
 */
function AiSection({
  settings,
  onPatch,
  storage,
}: {
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
  storage: RiffStorage;
}) {
  const provider = resolveAiProvider(settings);
  const providerId = provider.id;
  const isManual = providerId === MANUAL_AI_PROVIDER.id;

  const [keyDraft, setKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [keyReadFailed, setKeyReadFailed] = useState(false);

  const [models, setModels] = useState<AiModel[]>([]);
  const [modelsStatus, setModelsStatus] =
    useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [modelsError, setModelsError] = useState<AiFailureKind | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  const [endpointDraft, setEndpointDraft] = useState(settings.aiManualBaseUrl);
  const [manualSaveBusy, setManualSaveBusy] = useState(false);
  const [manualSaveError, setManualSaveError] =
    useState<ManualEndpointError | 'failed' | null>(null);
  const [manualId, setManualId] = useState('');

  const [cacheStep, setCacheStep] = useState<0 | 1>(0);
  const [cacheBusy, setCacheBusy] = useState(false);
  const [cacheLine, setCacheLine] = useState<string | null>(null);
  const [cacheError, setCacheError] = useState<string | null>(null);

  useEffect(() => {
    setEndpointDraft(settings.aiManualBaseUrl);
  }, [settings.aiManualBaseUrl]);

  useEffect(() => {
    if (isManual) setManualId(settings.aiModel);
  }, [isManual, settings.aiModel]);

  // Key presence for the selected provider; a failed read is never
  // presented as a configured key (extension rule).
  useEffect(() => {
    let cancelled = false;
    setKeyConfigured(null);
    setKeyReadFailed(false);
    void storage
      .getAiKey(providerId)
      .then((key) => {
        if (cancelled) return;
        setKeyConfigured(key !== null && key.trim().length > 0);
      })
      .catch(() => {
        if (!cancelled) {
          setKeyConfigured(false);
          setKeyReadFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [providerId, storage]);

  // Model catalog (static for Gemini, fetched otherwise). Manual
  // providers have no catalog.
  useEffect(() => {
    if (isManual) {
      setModels([]);
      setModelsStatus('idle');
      setModelsError(null);
      return;
    }
    let cancelled = false;
    setModelsStatus('loading');
    setModelsError(null);
    void listModels(resolveAiProvider(settings), nativeFetch)
      .then((loaded) => {
        if (cancelled) return;
        setModels(loaded);
        setModelsStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setModels([]);
        setModelsError(aiFailureKind(error));
        setModelsStatus('error');
      });
    return () => {
      cancelled = true;
    };
    // settings identity changes on every patch; provider + refresh drive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isManual, providerId, refreshNonce]);

  const selection =
    !isManual && modelsStatus === 'ready'
      ? resolveAiSelection({
          models,
          modelId: settings.aiModel,
          effort: settings.aiEffort,
          defaultModelId: provider.defaultModelId,
        })
      : null;

  // Persist the resolved default once the catalog lands (extension rule:
  // a stale saved id falls back to the provider default).
  useEffect(() => {
    if (selection === null) return;
    if (
      selection.modelId !== settings.aiModel ||
      selection.effort !== settings.aiEffort
    ) {
      onPatch({ aiModel: selection.modelId, aiEffort: selection.effort });
    }
  }, [onPatch, selection, settings.aiEffort, settings.aiModel]);

  const displayModelId = selection?.modelId ?? settings.aiModel;
  const displayEffort = selection?.effort ?? settings.aiEffort;
  const selectedModel =
    models.find((model) => model.id === displayModelId) ??
    (displayModelId.trim().length > 0
      ? manualAiModel(provider, displayModelId)
      : null);
  const modelOptions =
    selectedModel !== null &&
    !models.some((model) => model.id === selectedModel.id)
      ? [...models, selectedModel]
      : models;
  const efforts = selectedModel?.efforts ?? [];
  const view = aiSettingsView({
    isManual,
    modelsStatus,
    modelCount: models.length,
    effortCount: efforts.length,
  });
  const manualModel =
    !isManual &&
    modelsStatus === 'ready' &&
    displayModelId.trim().length > 0 &&
    !models.some((model) => model.id === displayModelId);

  const selectProvider = (nextProviderId: string) => {
    if (getAiProvider(nextProviderId) === null) return;
    setKeyDraft('');
    setKeyError(null);
    setKeyConfigured(false);
    setKeyReadFailed(false);
    setModels([]);
    setModelsStatus('idle');
    setModelsError(null);
    onPatch({ aiProvider: nextProviderId, aiModel: '', aiEffort: '' });
  };

  const chooseModel = (nextModelId: string) => {
    const id = nextModelId.trim();
    if (id.length === 0) return;
    const known = models.find((model) => model.id === id) ?? null;
    onPatch({ aiModel: id, aiEffort: pickEffortFor(known, settings.aiEffort) });
  };

  const saveKey = async () => {
    const value = keyDraft.trim();
    if (value.length === 0 || keyBusy) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      await storage.setAiKey(providerId, value);
      setKeyDraft('');
      setShowKey(false);
      setKeyConfigured(true);
      setKeyReadFailed(false);
    } catch {
      setKeyError('Không lưu được key. Thử lại.');
    } finally {
      setKeyBusy(false);
    }
  };

  const deleteKey = async () => {
    if (keyBusy) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      await storage.setAiKey(providerId, null);
      setKeyDraft('');
      setKeyConfigured(false);
      setKeyReadFailed(false);
    } catch {
      setKeyError('Không xoá được key. Thử lại.');
    } finally {
      setKeyBusy(false);
    }
  };

  const saveEndpoint = async () => {
    const normalized = normalizeManualBaseUrl(endpointDraft);
    if (!normalized.ok) {
      setManualSaveError(normalized.reason);
      return;
    }
    setManualSaveBusy(true);
    setManualSaveError(null);
    try {
      const changed =
        normalized.endpoint.baseUrl !== settings.aiManualBaseUrl;
      // Remove the old credential before exposing the new host, so a
      // concurrent reader can never pair the new URL with the old key.
      if (changed) {
        await storage.setAiKey(MANUAL_AI_PROVIDER.id, null);
      }
      onPatch({ aiManualBaseUrl: normalized.endpoint.baseUrl });
      if (changed) {
        setKeyConfigured(false);
        setKeyDraft('');
      }
    } catch {
      setManualSaveError('failed');
    } finally {
      setManualSaveBusy(false);
    }
  };

  const clearAiCache = async () => {
    if (cacheBusy) return;
    setCacheBusy(true);
    setCacheLine(null);
    setCacheError(null);
    try {
      await storage.clearAiTranslations();
      await storage.clearAiAnswers();
      resetAiTranslationCacheMemory();
      clearSentenceExplanationCache();
      setCacheStep(0);
      setCacheLine('Đã xoá cache AI.');
    } catch {
      setCacheError('Không xoá được cache AI. Thử lại.');
    } finally {
      setCacheBusy(false);
    }
  };

  const endpointErrorCopy = manualEndpointErrorCopy(manualSaveError);

  return (
    <div className="flex flex-col gap-2.5">
      {/* `/btw` (#184) first, like the extension AI tab: toggle +
          custom system prompt above the provider config. */}
      <PreferenceToggle
        checked={settings.aiBtwEnabled}
        hint="Mở bằng nút Hỏi AI ở Home/Player hoặc gõ /btw trong sheet Tra từ. Ở Player chat nối tiếp theo video với ngữ cảnh bạn chọn; ở Home hỏi nhanh không kèm video. Chat chỉ trong phiên app, không lưu lịch sử."
        label="Bật /btw hỏi AI"
        onChange={(checked) => onPatch({ aiBtwEnabled: checked })}
      />
      <BtwPromptField
        onChange={(value) => onPatch({ aiBtwSystemPrompt: value })}
        onReset={() => onPatch({ aiBtwSystemPrompt: '' })}
        value={settings.aiBtwSystemPrompt}
      />
      <Separator />
      <Field label="Provider">
        <Select
          items={AI_PROVIDERS.map((entry) => ({
            value: entry.id,
            label: entry.label,
          }))}
          onValueChange={(value) => {
            if (typeof value === 'string') selectProvider(value);
          }}
          value={providerId}
        >
          <SelectTrigger
            aria-label="AI provider"
            className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AI_PROVIDERS.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {provider.note !== undefined ? (
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {provider.note}
        </p>
      ) : null}

      {isManual ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Base URL
          </span>
          <div className="flex items-center gap-1">
            <Input
              aria-label="Base URL của endpoint AI"
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold"
              onChange={(event) => setEndpointDraft(event.target.value)}
              placeholder="https://api.example.com/v1"
              spellCheck={false}
              value={endpointDraft}
            />
            <Button
              className="min-h-11 shrink-0 px-3 text-sm"
              disabled={manualSaveBusy || endpointDraft.trim().length === 0}
              onClick={() => void saveEndpoint()}
              type="button"
            >
              Lưu endpoint
            </Button>
          </div>
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Client tự nối <code>/chat/completions</code>. HTTPS bắt buộc; HTTP
            chỉ dùng được với localhost/127.0.0.1. Đổi endpoint sẽ xoá key cũ.
          </p>
          {endpointErrorCopy !== null ? (
            <p className="text-[10px] leading-snug font-bold text-destructive">
              {endpointErrorCopy}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            API key
          </span>
          {keyConfigured ? (
            <Badge
              className="border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
              variant="secondary"
            >
              Đã lưu
            </Badge>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <Input
            aria-label={`API key ${provider.label}`}
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold"
            onChange={(event) => setKeyDraft(event.target.value)}
            placeholder={
              keyConfigured
                ? 'Dán key mới để thay key đã lưu'
                : isManual
                  ? 'Dán key nếu endpoint cần (tuỳ chọn)'
                  : `Dán API key ${provider.label}`
            }
            spellCheck={false}
            type={showKey ? 'text' : 'password'}
            value={keyDraft}
          />
          <Button
            aria-label={showKey ? 'Ẩn API key' : 'Hiện API key'}
            className="min-h-11 min-w-11 shrink-0 px-2"
            onClick={() => setShowKey((visible) => !visible)}
            type="button"
            variant="ghost"
          >
            {showKey ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </Button>
          <Button
            className="min-h-11 shrink-0 px-3 text-sm"
            disabled={keyDraft.trim().length === 0 || keyBusy}
            onClick={() => void saveKey()}
            type="button"
          >
            Lưu
          </Button>
          {keyConfigured ? (
            <Button
              aria-label="Xoá API key"
              className="min-h-11 min-w-11 shrink-0 px-2"
              disabled={keyBusy}
              onClick={() => void deleteKey()}
              type="button"
              variant="destructive"
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
        </div>
        {keyReadFailed ? (
          <p className="text-[10px] leading-snug font-bold text-destructive">
            Không đọc được key đã lưu. Đóng rồi mở lại Cài đặt để thử lại.
          </p>
        ) : (
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            {keyConfigured
              ? 'Key đã được lưu trên máy. Nhập key mới nếu muốn thay.'
              : isManual
                ? 'Key tuỳ chọn: local server có thể không cần. Có key thì gửi dạng Bearer.'
                : `Chưa có key. Lấy key từ ${provider.label} rồi dán vào đây.`}
          </p>
        )}
        {keyError !== null ? (
          <p className="text-[10px] leading-snug font-bold text-destructive">
            {keyError}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Model
          </span>
          {view.showCatalog && modelsStatus === 'ready' ? (
            <Button
              aria-label="Tải lại danh sách model"
              className="min-h-11 min-w-11 px-2"
              onClick={() => setRefreshNonce((n) => n + 1)}
              type="button"
              variant="ghost"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
            </Button>
          ) : null}
        </div>

        {isManual ? (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <Input
                aria-label="Model ID tự cấu hình"
                autoComplete="off"
                className="min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold"
                onChange={(event) => setManualId(event.target.value)}
                placeholder="model-id"
                spellCheck={false}
                value={manualId}
              />
              <Button
                className="min-h-11 shrink-0 px-3 text-sm"
                disabled={manualId.trim().length === 0}
                onClick={() => chooseModel(manualId)}
                type="button"
              >
                Dùng
              </Button>
            </div>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              Provider tự cấu hình không có catalog; nhập đúng Model ID mà
              endpoint chấp nhận.
            </p>
          </div>
        ) : null}

        {!isManual && modelsStatus === 'loading' ? (
          <p className="text-[11px] font-bold text-muted-foreground">
            Đang tải danh sách model…
          </p>
        ) : null}

        {!isManual && modelsStatus === 'ready' && models.length > 0 ? (
          <Select
            items={modelOptions.map((model) => ({
              value: model.id,
              label: model.name,
            }))}
            onValueChange={(value) => {
              if (typeof value === 'string') chooseModel(value);
            }}
            value={displayModelId}
          >
            <SelectTrigger
              aria-label="AI model"
              className="min-h-11 w-full border-2 border-foreground text-sm font-bold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {modelOptions.map((model) => (
                <SelectItem
                  className="items-start whitespace-normal"
                  key={model.id}
                  value={model.id}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{model.name}</span>
                    <span className="text-[10px] font-bold text-muted-foreground">
                      {aiModelPrice(model)}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        {!isManual && modelsStatus === 'error' ? (
          <p className="text-[10px] leading-snug font-bold text-destructive">
            {aiFailureCopy(modelsError ?? 'failed', provider.label)}
          </p>
        ) : null}

        {!isManual && modelsStatus === 'ready' && models.length === 0 ? (
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            Catalog không trả về model chat. Nhập ID thủ công hoặc thử lại.
          </p>
        ) : null}

        {!isManual && selectedModel !== null ? (
          <p className="text-[10px] leading-snug font-bold text-muted-foreground">
            {aiModelPrice(selectedModel)}
            {manualModel ? ' · ID thủ công' : ''}
          </p>
        ) : null}

        {view.showModelIdInput ? (
          <div className="flex items-center gap-1">
            <Input
              aria-label="Model ID thủ công"
              autoComplete="off"
              className="min-h-11 min-w-0 flex-1 border-2 border-foreground text-base font-bold"
              onChange={(event) => setManualId(event.target.value)}
              placeholder="model-id"
              spellCheck={false}
              value={manualId}
            />
            <Button
              className="min-h-11 shrink-0 px-3 text-sm"
              disabled={manualId.trim().length === 0}
              onClick={() => chooseModel(manualId)}
              type="button"
            >
              Dùng
            </Button>
            <Button
              className="min-h-11 shrink-0 px-3 text-sm"
              onClick={() => setRefreshNonce((n) => n + 1)}
              type="button"
              variant="outline"
            >
              <RefreshCw aria-hidden="true" className="size-4" />
              Thử lại
            </Button>
          </div>
        ) : null}
      </div>

      {view.showEffort ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
            Mức suy luận
          </span>
          <ToggleGroup
            aria-label="AI effort"
            className="comic-shadow-sm w-full rounded-lg border-2 border-foreground bg-card p-0.5"
            onValueChange={(values) => {
              const next = values[0];
              if (next !== undefined) onPatch({ aiEffort: next });
            }}
            value={displayEffort.length > 0 ? [displayEffort] : []}
          >
            {efforts.map((effort) => (
              <ToggleGroupItem
                className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                key={effort}
                value={effort}
              >
                {effortLabel(effort)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {efforts.includes('none') ? (
            <p className="text-[10px] font-bold text-muted-foreground">
              Tắt = không thinking, dịch nhanh hơn; chất lượng có thể giảm.
            </p>
          ) : null}
        </div>
      ) : null}

      <Separator />

      <div className="flex flex-col gap-2">
        {cacheStep === 0 ? (
          <Button
            className="min-h-11 w-full bg-destructive/10 px-3 text-destructive"
            onClick={() => setCacheStep(1)}
            type="button"
            variant="ghost"
          >
            Xoá cache AI
          </Button>
        ) : (
          <div className="flex flex-col gap-2" role="alert">
            <p className="text-sm leading-snug font-bold">
              Xoá mọi bản dịch AI, giải thích câu và bản dịch đoạn đã lưu trên
              máy này? Nội dung sẽ được tạo lại khi bạn dùng tiếp.
            </p>
            <div className="flex gap-2">
              <Button
                className="min-h-11 flex-1 px-3"
                disabled={cacheBusy}
                onClick={() => void clearAiCache()}
                type="button"
                variant="destructive"
              >
                Xoá cache
              </Button>
              <Button
                className="min-h-11 flex-1 px-3"
                disabled={cacheBusy}
                onClick={() => setCacheStep(0)}
                type="button"
                variant="outline"
              >
                Huỷ
              </Button>
            </div>
          </div>
        )}
        {cacheLine !== null ? (
          <p
            className="text-xs leading-snug font-black text-primary"
            role="status"
          >
            {cacheLine}
          </p>
        ) : null}
        {cacheError !== null ? (
          <p
            className="text-xs leading-snug font-black text-destructive"
            role="alert"
          >
            {cacheError}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
}: {
  ariaLabel: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      className="comic-shadow-sm flex-wrap gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5 w-full"
      onValueChange={(values) => {
        const next = options.find((option) => option.value === values[0]);
        if (next !== undefined) onChange(next.value);
      }}
      value={[value]}
    >
      {options.map((option) => (
        <ToggleGroupItem
          className="min-h-11 flex-1 basis-[28%] rounded-md px-2 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
