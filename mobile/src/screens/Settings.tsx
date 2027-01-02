/**
 * Settings (mobile spec §6.7): four tabs — Chung, Hiển thị, Luyện tập,
 * AI. Hiển thị groups Bản dịch, Phụ đề and Transcript; Phụ đề
 * (owner request 2026-12-15, row added 2027-01-01) styles both the
 * in-video overlay and the under-player row with the shared extension
 * style fields and placement toggle. Chung owns the P1 core — theme,
 * all five extension skins, auto-scroll, opt-in **Phát nền ở Xem**
 * (mobile spec §8.8), game toggle, edge-extras tolerance, storage usage +
 * two-step wipe. Luyện tập owns the Máy nghe engine
 * core (#173): Ưu tiên AI switch, OS STT status, Gemini key status + live
 * model, mic permission status, the Google TTS pronunciation group
 * (#226, moved here from the AI tab) and the AI of Mẫu câu (#261). Dịch owns the EN–VI translation
 * settings (#181 YouTube, #182 AI branch). AI owns the BYOK provider
 * config (#182): provider, key (Keychain/Keystore), model, effort,
 * manual endpoint, and the AI translation cache clear.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  ArrowLeft,
  BookOpenText,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';

import {
  AI_PROVIDERS,
  GEMINI_TTS_MODEL_ID,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  getAiProvider,
  lessonResetForAiProvider,
  MANUAL_AI_PROVIDER,
  manualAiModel,
  resolveAiProvider,
  resolveGeminiTtsModel,
  resolveGeminiTtsVoice,
  type AiFailureKind,
  type AiUsageMeter,
  type AiUsageSnapshot,
} from '@riff/lib/ai';
import { aiFailureCopy } from '@riff/lib/ai/copy';
import {
  LIVE_TRANSCRIBE_MODELS,
  resolveLiveTranscriptionModel,
} from '@riff/lib/live-transcribe';
import { EXPLAIN_LEVELS } from '@riff/lib/sentence-explain';
import type { MicPermissionState } from '@riff/lib/recorder';
import type {
  RiffStorage,
  Settings,
  ThemeMode,
  ThemeStyle,
} from '@riff/lib/storage';

import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import { SettingsGroup } from '@riff/components/SettingsGroup';
import { KittenTtsSettingsCard } from '@riff/components/KittenTtsSettingsCard';
import { TinyasrSettingsCard } from '@riff/components/TinyasrSettingsCard';
import { kittenTtsSettingsView } from '@riff/lib/kitten-tts/view';
import { tinyasrSettingsView } from '@riff/lib/tinyasr/view';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Progress } from '@riff/components/ui/progress';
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
} from '@riff/lib/dictation-game/library';
import {
  ApiKeyField,
  BaseUrlField,
  EffortField,
  Field,
  ModelField,
  ProviderField,
  saveEndpoint,
} from '@/screens/AiFields';
import { BtwPromptField } from '@/screens/BtwPromptField';
import { LessonSettings } from '@/screens/LessonSettings';
import { PageSubtitleSettings } from '@/screens/PageSubtitleSettings';
import { TranscriptSettings } from '@/screens/TranscriptSettings';
import { ResetJourney } from '@/screens/ResetJourney';
import {
  geminiKeyStatusView,
  micPermissionView,
  osSpeechStatusView,
  PREFER_AI_HINT,
  SPEAKING_FOOTER_HINT,
} from '@/state/speaking-view';
import { useKittenTtsModel } from '@/state/use-kitten-tts-model';
import { useTinyasrModel } from '@/state/use-tinyasr-model';
import {
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  formatBytes,
  resolveDark,
  type SettingsTabId,
} from '@/state/settings-view';
import { aiTranslationFailureCopy } from '@/state/ai-translation';
import { resetAiTranslationCacheMemory } from '@/state/ai-translation-cache';
import { clearSentenceExplanationCache } from '@/state/article-explain';
import {
  aiSettingsView,
  pickEffortFor,
  resolveAiSelection,
  usageMeterCopy,
  usageMeterLabel,
} from '@/state/ai-settings-view';
import { useKeyPresence, useModelCatalog } from '@/state/use-ai-fields';
import { useAiUsage, type AiUsageStatus } from '@/state/use-ai-usage';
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

const AI_PROVIDER_ITEMS = AI_PROVIDERS.map((provider) => ({
  value: provider.id,
  label: provider.label,
}));

type SettingsScreenProps = {
  storage: RiffStorage;
  onAppearanceChange?: (theme: ThemeMode, skin: ThemeStyle) => void;
  onGameChange?: (enabled: boolean) => void;
  onDataCleared?: () => void;
  /** Open Tàng Kinh Các (#179) — works with the game off too. */
  onOpenLibrary?: () => void;
  /** Xoá hành trình (#179): fresh game profile through the shell hook; resolves true only when persisted (#185 review). */
  onResetGame?: () => Promise<boolean>;
  /** Opened from the Mẫu câu tab: show its group, once. */
  openAtLesson?: boolean;
  /** Back to the screen that sent the learner here. */
  onBack?: () => void;
};

export function SettingsScreen({
  storage,
  onAppearanceChange,
  onGameChange,
  onDataCleared,
  onOpenLibrary,
  onResetGame,
  openAtLesson = false,
  onBack,
}: SettingsScreenProps) {
  const [tab, setTab] = useState<SettingsTabId>(
    openAtLesson ? 'speak' : 'general',
  );
  const [reveal, setReveal] = useState(openAtLesson);
  const revealed = useCallback(() => setReveal(false), []);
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
      <header className="flex shrink-0 items-center gap-2 px-4 pt-4">
        {onBack === undefined ? null : (
          <button
            aria-label="Quay lại"
            className="-my-2 -ml-2 grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md"
            onClick={onBack}
            type="button"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
        )}
        <h1 className="comic-title text-2xl leading-none">Cài đặt</h1>
      </header>
      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        onValueChange={(value) => {
          if (typeof value === 'string') {
            setTab(value as SettingsTabId);
          }
        }}
        value={tab}
      >
        {/* Four balanced equal triggers (owner request 2027-01-01):
            boxed comic list like the extension, with 44pt targets and a
            clear primary active state. */}
        <TabsList
          aria-label="Mục cài đặt"
          className="comic-shadow-sm mx-4 mt-3 flex h-auto! min-h-11 w-[calc(100%-2rem)] min-w-0 shrink-0 rounded-lg border-2 border-foreground bg-muted/60 p-0.5"
        >
          {SETTINGS_TABS.map((entry) => (
            <TabsTrigger
              className="min-h-11 min-w-0 flex-1 rounded-md px-1 text-xs font-black whitespace-nowrap data-active:bg-primary data-active:text-primary-foreground dark:data-active:bg-primary dark:data-active:text-primary-foreground"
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
            <div className="flex flex-col gap-4">
              <SettingsGroup title="Giao diện">
                <Field label="Kiểu">
                  <Segmented
                    ariaLabel="Kiểu giao diện"
                    oneRow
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
              </SettingsGroup>

              <SettingsGroup title="Xem video">
                <PreferenceToggle
                  checked={settings.autoScroll}
                  hint="Ở Xem, danh sách tự cuộn theo câu đang phát."
                  label="Tự cuộn transcript"
                  onChange={(checked) =>
                    patchSettings({ autoScroll: checked })
                  }
                />

                <PreferenceToggle
                  checked={settings.pauseVideoOnLookup}
                  hint="Video dừng khi mở kết quả tra từ và phát tiếp khi đóng."
                  label="Dừng video khi tra từ"
                  onChange={(checked) =>
                    patchSettings({ pauseVideoOnLookup: checked })
                  }
                />

                <PreferenceToggle
                  checked={settings.backgroundAudio}
                  hint="Video ở Xem vẫn ra tiếng khi ẩn app hoặc khoá máy."
                  label="Phát nền ở Xem"
                  onChange={(checked) => {
                    if (checked) {
                      void requestBackgroundAudioNotificationPermission();
                    }
                    patchSettings({ backgroundAudio: checked });
                  }}
                />

                <PreferenceToggle
                  checked={settings.autoNext}
                  hint="Hết video ở Xem thì phát video kế tiếp của playlist hoặc kênh; app tự hỏi YouTube danh sách và video đó. Hàng chờ tự phát cả khi tắt: app tải video đã xếp."
                  label="Tự chuyển video"
                  onChange={(checked) => patchSettings({ autoNext: checked })}
                />
              </SettingsGroup>

              <SettingsGroup title="Học & trò chơi">
                <PreferenceToggle
                  checked={settings.dictationIgnoreEdgeExtras}
                  hint="Tiếng có thể lệch phụ đề một hai từ: thiếu hay thừa ở đầu/cuối câu không tính lỗi."
                  label="Bỏ qua từ lệch đầu/cuối"
                  onChange={(checked) =>
                    patchSettings({ dictationIgnoreEdgeExtras: checked })
                  }
                />
                <PreferenceToggle
                  checked={settings.dictationGame}
                  hint="Chép câu để đi hành trình Tây Du Ký. Tắt sẽ ẩn tab Hành trình, hồ sơ vẫn giữ."
                  label="Game Nghe chép"
                  onChange={(checked) =>
                    patchSettings({ dictationGame: checked })
                  }
                />

                {onOpenLibrary !== undefined ? (
                  <Button
                    className="h-auto min-h-11 w-full justify-start gap-3 px-3 py-2.5 text-left whitespace-normal"
                    onClick={onOpenLibrary}
                    type="button"
                    variant="outline"
                  >
                    <BookOpenText
                      aria-hidden="true"
                      className="size-5 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-black">
                        {DICTATION_GAME_LIBRARY_TITLE}
                      </span>
                      {gameCollections !== null &&
                      dictationGameLibraryHasContent(
                        gameCollections.scriptures,
                        gameCollections.ngos,
                      ) ? (
                        <span
                          aria-live="polite"
                          className="block text-xs font-black text-muted-foreground tabular-nums"
                        >
                          {dictationGameLibrarySummary(
                            gameCollections.scriptures,
                            gameCollections.ngos,
                          )}
                        </span>
                      ) : null}
                      <span className="block text-[11px] leading-snug font-bold text-muted-foreground">
                        {DICTATION_GAME_LIBRARY_SETTINGS_HINT}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground"
                    />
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
              </SettingsGroup>

              <SettingsGroup title="Dữ liệu trên máy">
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
              </SettingsGroup>
            </div>
          )}
        </TabsContent>

        <TabsContent
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
          value="display"
        >
          {settings === null ? (
            <SettingsLoadBlock loadFailed={loadFailed} onRetry={() => {
                        setLoadFailed(false);
                        setLoadNonce((n) => n + 1);
                      }} />
          ) : (
            <div className="flex flex-col gap-4">
              <SettingsGroup title="Bản dịch">
                <TranslationSection
                  onPatch={patchSettings}
                  settings={settings}
                  storage={storage}
                />
              </SettingsGroup>
              <SettingsGroup title="Phụ đề">
                <PageSubtitleSettings
                  onPageSubtitleChange={(enabled) =>
                    patchSettings({ pageSubtitle: enabled })
                  }
                  onPageSubtitleInVideoChange={(inVideo) =>
                    patchSettings({ pageSubtitleInVideo: inVideo })
                  }
                  onStyleChange={(style) =>
                    patchSettings({ pageSubtitleStyle: style })
                  }
                  pageSubtitle={settings.pageSubtitle}
                  pageSubtitleInVideo={settings.pageSubtitleInVideo}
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
              </SettingsGroup>
              <SettingsGroup title="Transcript">
                <TranscriptSettings
                  onStyleChange={(style) =>
                    patchSettings({ transcriptStyle: style })
                  }
                  style={settings.transcriptStyle}
                />
              </SettingsGroup>
            </div>
          )}
        </TabsContent>
        <TabsContent
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
          value="speak"
        >
          {settings === null ? (
            <SettingsLoadBlock loadFailed={loadFailed} onRetry={() => {
                        setLoadFailed(false);
                        setLoadNonce((n) => n + 1);
                      }} />
          ) : (
            <SpeakingSection
              onOpenAiTab={() => setTab('ai')}
              onPatch={patchSettings}
              onRevealed={revealed}
              reveal={reveal}
              settings={settings}
              storage={storage}
            />
          )}
        </TabsContent>
        <TabsContent
          className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(0.75rem+var(--tab-bar-clearance))]"
          value="ai"
        >
          {settings === null ? (
            <SettingsLoadBlock loadFailed={loadFailed} onRetry={() => {
                        setLoadFailed(false);
                        setLoadNonce((n) => n + 1);
                      }} />
          ) : (
            <AiSection
              onPatch={patchSettings}
              settings={settings}
              storage={storage}
            />
          )}
        </TabsContent>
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
 * Settings → Luyện tập core (spec §6.7 mục 4): the **Ưu tiên AI** engine switch,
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
  reveal,
  onRevealed,
}: {
  storage: RiffStorage;
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
  onOpenAiTab: () => void;
  reveal: boolean;
  onRevealed: () => void;
}) {
  const [osAvailability, setOsAvailability] =
    useState<SpeechAvailability | null>(null);
  const [micState, setMicState] = useState<MicPermissionState | null>(null);
  const [keyProbe, setKeyProbe] = useState<GeminiKeyProbe | null>(null);
  /** A key saved below is read again. */
  const [keyNonce, setKeyNonce] = useState(0);
  const tinyasrModel = useTinyasrModel();

  useEffect(() => {
    let cancelled = false;
    void osSpeechAvailability().then((next) => {
      if (!cancelled) setOsAvailability(next);
    });
    void checkMicPermission().then((next) => {
      if (!cancelled) setMicState(next);
    });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  useEffect(() => {
    let cancelled = false;
    void probeGeminiKey(storage).then((next) => {
      if (!cancelled) setKeyProbe(next);
    });
    return () => {
      cancelled = true;
    };
  }, [keyNonce, storage]);

  const deviceView = osSpeechStatusView(osAvailability);
  const keyView = geminiKeyStatusView(keyProbe);
  const micView = micPermissionView(micState);
  const tinyasrView = tinyasrSettingsView({
    preferAi: settings.aiLivePreferAi,
    enabled: settings.aiLiveTinyasr,
    model: tinyasrModel,
  });
  const changeTinyasr = (checked: boolean) => {
    if (
      checked &&
      (tinyasrModel.status === 'missing' || tinyasrModel.status === 'error')
    ) {
      tinyasrModel.download();
    }
    onPatch({ aiLiveTinyasr: checked });
  };
  const removeTinyasr = () => {
    tinyasrModel.remove();
    onPatch({ aiLiveTinyasr: false });
  };

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup title="Máy nghe">
        <PreferenceToggle
          checked={settings.aiLivePreferAi}
          hint={PREFER_AI_HINT}
          label="Ưu tiên AI"
          onChange={(checked) => onPatch({ aiLivePreferAi: checked })}
        />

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

        <TinyasrSettingsCard
          checked={settings.aiLiveTinyasr}
          onChange={changeTinyasr}
          onDownload={tinyasrModel.download}
          onRemove={removeTinyasr}
          view={tinyasrView}
        />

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

        <p className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground">
          {SPEAKING_FOOTER_HINT}
        </p>
      </SettingsGroup>

      <SettingsGroup title="Phát âm">
        <TtsSection onPatch={onPatch} settings={settings} />
      </SettingsGroup>

      <SettingsGroup title="Mẫu câu">
        <LessonSettings
          onKeySaved={() => setKeyNonce((n) => n + 1)}
          onPatch={onPatch}
          onRevealed={onRevealed}
          reveal={
            reveal &&
            osAvailability !== null &&
            micState !== null &&
            keyProbe !== null
          }
          settings={settings}
          storage={storage}
        />
      </SettingsGroup>
    </div>
  );
}

/**
 * Settings → Luyện tập: lookup pronunciation through Google Gemini TTS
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
  const kittenModel = useKittenTtsModel();
  const kittenView = kittenTtsSettingsView(kittenModel);
  return (
    <div className="flex flex-col gap-2.5">
      <PreferenceToggle
        checked={settings.aiTtsEnabled}
        hint="Dùng cho nút loa trong sheet Tra từ, không đổi bản dịch."
        label="Ưu tiên AI"
        onChange={(checked) => onPatch({ aiTtsEnabled: checked })}
      />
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
      <KittenTtsSettingsCard
        largeTarget
        onDownload={kittenModel.download}
        onRemove={kittenModel.remove}
        onVoiceChange={(voice) => onPatch({ kittenTtsVoice: voice })}
        view={kittenView}
        voice={settings.kittenTtsVoice}
      />
    </div>
  );
}

/**
 * Settings → Hiển thị → Bản dịch (#181/#182, spec §6.7 mục 2): enable switch, source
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
      <PreferenceToggle
        checked={settings.translationEnabled}
        hint={MOBILE_TRANSLATION_ENABLED_HINT}
        label="Bật bản dịch EN–VI"
        onChange={(checked) =>
          onPatch({ translationEnabled: checked })
        }
      />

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
            <PreferenceToggle
              checked={settings.preferVietnameseCaptions}
              hint={MOBILE_TRANSLATION_PREFER_VI_HINT}
              label="Ưu tiên phụ đề VI có sẵn"
              onChange={(checked) =>
                onPatch({ preferVietnameseCaptions: checked })
              }
            />
          ) : null}
          {resolved.effectiveSource === 'auto' ? (
            <PreferenceToggle
              checked={settings.preferAiOverOnDevice}
              hint={MOBILE_TRANSLATION_PREFER_AI_HINT}
              label="Ưu tiên AI trong Tự động"
              onChange={(checked) =>
                onPatch({ preferAiOverOnDevice: checked })
              }
            />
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

const USAGE_METERS = ['rolling', 'weekly', 'monthly'] as const;

function UsageMeterRow({
  meterKey,
  meter,
}: {
  meterKey: (typeof USAGE_METERS)[number];
  meter: AiUsageMeter;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
        <span>{usageMeterLabel(meterKey)}</span>
        <span
          className={
            meter.status === 'rate-limited' ? 'text-destructive' : undefined
          }
        >
          {usageMeterCopy(meter)}
        </span>
      </div>
      <Progress
        aria-label={`Đã dùng ${usageMeterLabel(meterKey)}: ${meter.percent}%`}
        className="h-2 gap-0 [&_[data-slot=progress-indicator]]:bg-primary [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:border-2 [&_[data-slot=progress-track]]:border-foreground [&_[data-slot=progress-track]]:bg-muted"
        max={100}
        value={meter.percent}
      />
    </div>
  );
}

function AiUsageCard({
  providerLabel,
  keyConfigured,
  usage,
  status,
  error,
  onRefresh,
}: {
  providerLabel: string;
  keyConfigured: boolean;
  usage: AiUsageSnapshot | null;
  status: AiUsageStatus;
  error: AiFailureKind | null;
  onRefresh: () => void;
}) {
  const meters = USAGE_METERS.flatMap((key) => {
    const meter = usage?.[key] ?? null;
    return meter === null ? [] : [{ key, meter }];
  });
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border-2 border-foreground/20 bg-muted/40 p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-black tracking-[0.08em] uppercase">
          Usage
        </p>
        <Button
          className="min-h-11 px-3 text-sm"
          disabled={!keyConfigured || status === 'loading'}
          onClick={onRefresh}
          type="button"
          variant="outline"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          Kiểm tra key
        </Button>
      </div>

      {!keyConfigured ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Lưu key để xem giới hạn 5 giờ, tuần và tháng của {providerLabel}.
        </p>
      ) : status === 'idle' || status === 'loading' ? (
        <p className="text-[11px] font-bold text-muted-foreground">
          Đang kiểm tra key…
        </p>
      ) : status === 'error' ? (
        <div className="flex flex-col gap-1">
          <p className="text-[11px] leading-snug font-bold text-destructive">
            {aiFailureCopy(error ?? 'failed', providerLabel)}
          </p>
          <Button
            className="min-h-11 self-start px-3 text-sm"
            onClick={onRefresh}
            type="button"
            variant="outline"
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            Thử lại
          </Button>
        </div>
      ) : meters.length === 0 ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Provider này không trả về số liệu usage. Key vẫn dùng được nếu model
          chạy.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {meters.map(({ key, meter }) => (
            <UsageMeterRow key={key} meter={meter} meterKey={key} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Settings → AI (#182, spec §6.7 mục 5): BYOK provider config mirroring
 * the extension's AiSettingsSection — provider select, manual endpoint
 * (no browser permission step on mobile; changing the endpoint clears
 * the old manual key first), masked API key with show/hide + save +
 * delete, model catalog (static for Gemini) or free-text Model ID, the
 * effort toggle group when the model advertises efforts, the OpenCode Go
 * usage card (auto-checked while the tab is open and a key is saved),
 * the two-step AI translation cache clear, the lookup TTS section
 * (#183), and the `/btw` toggle + custom system prompt (#184). Mobile
 * deltas: all controls ≥44pt and inputs at `text-base` (16px) so iOS
 * does not auto-zoom the page on focus (the Home link input precedent).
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

  const keys = useKeyPresence(storage, providerId);
  const catalog = useModelCatalog(provider);
  const { models, status: modelsStatus } = catalog;
  const usage = useAiUsage({
    provider,
    storage,
    keyConfigured: keys.configured,
    onKeyMissing: keys.update,
  });

  const [cacheStep, setCacheStep] = useState<0 | 1>(0);
  const [cacheBusy, setCacheBusy] = useState(false);
  const [cacheLine, setCacheLine] = useState<string | null>(null);
  const [cacheError, setCacheError] = useState<string | null>(null);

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
  const efforts = selectedModel?.efforts ?? [];
  const view = aiSettingsView({
    isManual,
    hasUsage: provider.usageUrl !== undefined,
    modelsStatus,
    modelCount: models.length,
    effortCount: efforts.length,
  });

  const selectProvider = (nextProviderId: string) => {
    if (getAiProvider(nextProviderId) === null) return;
    onPatch({
      aiProvider: nextProviderId,
      aiModel: '',
      aiEffort: '',
      ...lessonResetForAiProvider(settings),
    });
  };

  const chooseModel = (nextModelId: string) => {
    const id = nextModelId.trim();
    if (id.length === 0) return;
    const known = models.find((model) => model.id === id) ?? null;
    onPatch({ aiModel: id, aiEffort: pickEffortFor(known, settings.aiEffort) });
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

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup title="Nhà cung cấp AI">
      <ProviderField
        ariaLabel="AI provider"
        items={AI_PROVIDER_ITEMS}
        onChange={selectProvider}
        value={providerId}
      />
      {provider.note !== undefined ? (
        <p className="text-[10px] leading-snug font-bold text-muted-foreground">
          {provider.note}
        </p>
      ) : null}

      {isManual ? (
        <BaseUrlField
          baseUrl={settings.aiManualBaseUrl}
          onSave={async (raw) => {
            const result = await saveEndpoint(storage, raw, (baseUrl) =>
              onPatch({ aiManualBaseUrl: baseUrl }),
            );
            if (result.ok && result.changed) keys.update(false);
            return result;
          }}
        />
      ) : null}

      <ApiKeyField
        configured={keys.configured}
        isManual={isManual}
        key={providerId}
        onDelete={async () => {
          await storage.setAiKey(providerId, null);
          usage.reset();
          keys.update(false);
        }}
        onSave={async (key) => {
          await storage.setAiKey(providerId, key);
          usage.reset();
          keys.update(true);
        }}
        providerLabel={provider.label}
        readFailed={keys.readFailed}
      />

      <ModelField
        ariaLabel="AI model"
        error={catalog.error}
        isManual={isManual}
        key={`model:${providerId}`}
        manualInputLabel="Model ID tự cấu hình"
        modelId={displayModelId}
        models={models}
        note="Dùng cho dịch, giải thích và Hỏi AI. Mẫu câu chọn model riêng trong Luyện tập."
        onChoose={chooseModel}
        onRefresh={catalog.refresh}
        providerLabel={provider.label}
        selectedModel={selectedModel}
        status={modelsStatus}
      />

      {view.showEffort ? (
        <EffortField
          ariaLabel="AI effort"
          efforts={efforts}
          hint={
            efforts.includes('none')
              ? 'Tắt = không thinking, dịch nhanh hơn; chất lượng có thể giảm.'
              : null
          }
          onChange={(effort) => onPatch({ aiEffort: effort })}
          value={displayEffort}
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <p className="text-[11px] font-black tracking-[0.08em] uppercase">
          Trình độ giải thích câu
        </p>
        <Select
          items={[
            { value: 'none', label: 'Không chọn' },
            ...EXPLAIN_LEVELS.map((level) => ({
              value: level,
              label: level,
            })),
          ]}
          onValueChange={(value) => {
            if (typeof value === 'string') {
              onPatch({ aiExplainLevel: value === 'none' ? '' : value });
            }
          }}
          value={
            EXPLAIN_LEVELS.includes(
              settings.aiExplainLevel as (typeof EXPLAIN_LEVELS)[number],
            )
              ? settings.aiExplainLevel
              : 'none'
          }
        >
          <SelectTrigger
            aria-label="Trình độ giải thích câu"
            className="min-h-11 w-full border-2 border-foreground font-bold"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Không chọn</SelectItem>
            {EXPLAIN_LEVELS.map((level) => (
              <SelectItem key={level} value={level}>
                {level}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          Chỉ là mức bạn tự khai để AI giải thích vừa sức, không phải bài kiểm
          tra hay điểm đánh giá.
        </p>
      </div>

      {view.showUsage ? (
        <AiUsageCard
          error={usage.error}
          keyConfigured={keys.configured}
          onRefresh={usage.refresh}
          providerLabel={provider.label}
          status={usage.status}
          usage={usage.usage}
        />
      ) : null}

      </SettingsGroup>

      <SettingsGroup title="Hỏi AI với /btw">
      <PreferenceToggle
        checked={settings.aiBtwEnabled}
        hint="Mở bằng nút Hỏi AI ở Home/Player, hoặc gõ /btw ở ô tìm trên màn Học hoặc trong sheet Tra từ. Ở Player chat nối tiếp theo video với ngữ cảnh bạn chọn; ở Home hỏi nhanh không kèm video. Chat chỉ trong phiên app, không lưu lịch sử."
        label="Bật /btw hỏi AI"
        onChange={(checked) => onPatch({ aiBtwEnabled: checked })}
      />
      {settings.aiBtwEnabled ? (
        <BtwPromptField
          onChange={(value) => onPatch({ aiBtwSystemPrompt: value })}
          onReset={() => onPatch({ aiBtwSystemPrompt: '' })}
          value={settings.aiBtwSystemPrompt}
        />
      ) : null}
      </SettingsGroup>

      <SettingsGroup title="Dữ liệu AI">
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
      </SettingsGroup>
    </div>
  );
}

function Segmented<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  oneRow = false,
}: {
  ariaLabel: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  /** Five equal columns on one row (the skins); a long name breaks inside its cell. */
  oneRow?: boolean;
}) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      className={`comic-shadow-sm w-full gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5 ${
        oneRow ? 'grid grid-cols-5' : 'flex-wrap'
      }`}
      onValueChange={(values) => {
        const next = options.find((option) => option.value === values[0]);
        if (next !== undefined) onChange(next.value);
      }}
      value={[value]}
    >
      {options.map((option) => (
        <ToggleGroupItem
          className={`min-h-11 rounded-md font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground ${
            oneRow
              ? 'min-w-0 px-0 text-xs leading-tight whitespace-normal'
              : 'flex-1 basis-[28%] px-2 text-sm'
          }`}
          key={option.value}
          value={option.value}
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
