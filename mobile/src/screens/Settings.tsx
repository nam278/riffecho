/**
 * Settings (mobile spec §6.7): four tabs in extension order — mobile has
 * no Phụ đề tab because it has no subtitle overlay/page strip to style
 * (owner-directed 2026-12-13). Thiết lập chung owns the P1 core — theme,
 * all five extension skins, auto-scroll, game toggle, edge-extras
 * tolerance, storage usage + two-step wipe. Nói owns the Máy nghe engine
 * core (#173): Ưu tiên AI switch, OS STT status, Gemini key status + live
 * model, mic permission status. Dịch owns the YouTube EN–VI translation
 * settings (#181; the AI branch lands with the AI tab in #182). AI is a
 * crash-free shell until then.
 */
import { useEffect, useState } from 'react';

import { BookOpenText, ChevronRight } from 'lucide-react';

import { GEMINI_PROVIDER } from '@riff/lib/ai';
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

import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';
import { Separator } from '@riff/components/ui/separator';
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
import { geminiKeyConfigured } from '@/platform/gemini-live';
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
import { ResetJourney } from '@/screens/ResetJourney';
import {
  geminiKeyStatusView,
  micPermissionView,
  osSpeechStatusView,
  PREFER_AI_HINT,
  SPEAKING_FOOTER_HINT,
} from '@/state/speaking-view';
import {
  SETTINGS_TAB_PLACEHOLDERS,
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  formatBytes,
  type SettingsTabId,
} from '@/state/settings-view';
import {
  MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT,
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
  /** Xoá hành trình (#179): fresh game profile through the shell hook. */
  onResetGame?: () => void;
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
          className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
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
                  onReset={() => {
                    onResetGame();
                    const fresh = createDefaultDictationGameProfile(0);
                    setGameCollections({
                      scriptures: fresh.journey.scriptures,
                      ngos: fresh.journey.ngos,
                    });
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
                className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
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
                    onPatch={patchSettings}
                    settings={settings}
                    storage={storage}
                  />
                )}
              </TabsContent>
            ) : entry.id === 'translate' ? (
              <TabsContent
                className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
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
                className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
                key={entry.id}
                value="ai"
              >
                <Placeholder tab="ai" />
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
 * Settings → Nói core (spec §6.7 mục 4): the **Ưu tiên AI** engine switch,
 * real OS STT status, Gemini key status + live model, mic permission
 * status. The Gemini key is entered here for now — the AI tab that owns
 * key entry in the extension is still a shell on mobile (one documented
 * deviation, to move when the AI tab lands). The key stays local
 * (`ai:key:gemini` via the shared storage), never logged.
 */
function SpeakingSection({
  storage,
  settings,
  onPatch,
}: {
  storage: RiffStorage;
  settings: Settings;
  onPatch: (patch: Partial<Settings>) => void;
}) {
  const [osAvailability, setOsAvailability] =
    useState<SpeechAvailability | null>(null);
  const [micState, setMicState] = useState<MicPermissionState | null>(null);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [keyDraft, setKeyDraft] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void osSpeechAvailability().then((next) => {
      if (!cancelled) setOsAvailability(next);
    });
    void checkMicPermission().then((next) => {
      if (!cancelled) setMicState(next);
    });
    void geminiKeyConfigured(storage).then((next) => {
      if (!cancelled) setKeyConfigured(next);
    });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  const refreshKey = async () => {
    setKeyConfigured(await geminiKeyConfigured(storage));
  };

  const saveKey = async () => {
    const value = keyDraft.trim();
    if (value.length === 0 || keyBusy) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      await storage.setAiKey(GEMINI_PROVIDER.id, value);
      setKeyDraft('');
      await refreshKey();
    } catch {
      setKeyError('Không lưu được key. Thử lại sau ít phút.');
    } finally {
      setKeyBusy(false);
    }
  };

  const deleteKey = async () => {
    if (keyBusy) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      await storage.setAiKey(GEMINI_PROVIDER.id, null);
      await refreshKey();
    } catch {
      setKeyError('Không xoá được key. Thử lại sau ít phút.');
    } finally {
      setKeyBusy(false);
    }
  };

  const deviceView = osSpeechStatusView(osAvailability);
  const keyView = geminiKeyStatusView(keyConfigured);
  const micView = micPermissionView(micState);
  const liveModel =
    LIVE_TRANSCRIBE_MODELS.find(
      (model) =>
        model.id === resolveLiveTranscriptionModel(settings.aiLiveModel),
    ) ?? LIVE_TRANSCRIBE_MODELS[0];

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
        <div className="flex gap-2">
          <Input
            aria-label="API key Google Gemini"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1"
            onChange={(event) => setKeyDraft(event.target.value)}
            placeholder="Dán API key Google Gemini…"
            type="password"
            value={keyDraft}
          />
          <Button
            className="min-h-11 shrink-0 px-3 text-sm"
            disabled={keyBusy || keyDraft.trim().length === 0}
            onClick={() => void saveKey()}
            type="button"
          >
            Lưu key
          </Button>
        </div>
        {keyConfigured ? (
          <Button
            className="min-h-11 w-full bg-destructive/10 px-3 text-sm text-destructive"
            disabled={keyBusy}
            onClick={() => void deleteKey()}
            type="button"
            variant="ghost"
          >
            Xoá key
          </Button>
        ) : null}
        {keyError !== null ? (
          <p
            className="text-[10px] leading-snug font-bold text-destructive"
            role="alert"
          >
            {keyError}
          </p>
        ) : null}
        {settings.aiLivePreferAi ? (
          <div className="flex flex-col gap-1">
            <p className="text-[11px] font-black tracking-[0.08em] uppercase">
              Model nghe trực tiếp
            </p>
            <p className="text-sm font-black">{liveModel.label}</p>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              {liveModel.hint}
            </p>
          </div>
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
    </div>
  );
}

/**
 * Settings → Dịch (#181, spec §6.7 mục 2): enable switch, source picker
 * (Tự động / YouTube / AI — never on-device; a legacy stored value shows
 * the hint and resolves as auto), the two Ưu tiên toggles with the
 * extension hints, a YouTube-ready status box, and the two-step clear
 * of the `mobile:vi:*` caches. An explicit AI source is disclosed as
 * unavailable in this phase — no silent fallback; #182 wires the branch.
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
  const resolved = resolveMobileTranslation(settings);
  const [keyConfigured, setKeyConfigured] = useState<boolean | null>(null);
  const [clearStep, setClearStep] = useState<0 | 1>(0);
  const [clearBusy, setClearBusy] = useState(false);
  const [clearLine, setClearLine] = useState<string | null>(null);
  const [clearError, setClearError] = useState<string | null>(null);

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
          {resolved.effectiveSource === 'ai' ? (
            <p
              className="rounded-md border-2 border-foreground/30 bg-muted/60 px-2 py-1.5 text-[10px] leading-snug font-bold text-muted-foreground"
              role="status"
            >
              {MOBILE_TRANSLATION_AI_UNAVAILABLE_HINT}
              {keyConfigured === false
                ? ' Chưa có API key AI cho nhà cung cấp đã chọn.'
                : ''}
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

function Placeholder({ tab }: { tab: 'ai' }) {
  const copy = SETTINGS_TAB_PLACEHOLDERS[tab];
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <h2 className="text-xl font-black">{copy.title}</h2>
      <p className="text-sm text-muted-foreground">{copy.description}</p>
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
