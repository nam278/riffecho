/**
 * Settings (mobile spec §6.7, ticket #166): five tabs in extension order.
 * Thiết lập chung owns the P1 core — theme, all five extension skins,
 * auto-scroll, game toggle, edge-extras tolerance, storage usage + two-step
 * wipe. Dịch / Phụ đề / Nói / AI are crash-free shells until their phases land.
 */
import { useEffect, useState } from 'react';

import type {
  RiffStorage,
  Settings,
  ThemeMode,
  ThemeStyle,
} from '@riff/lib/storage';

import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import { Button } from '@riff/components/ui/button';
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
import { clearAllLocalData } from '@/state/library';
import {
  SETTINGS_TAB_PLACEHOLDERS,
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  formatBytes,
  type SettingsTabId,
} from '@/state/settings-view';

type SettingsScreenProps = {
  storage: RiffStorage;
  onAppearanceChange?: (theme: ThemeMode, skin: ThemeStyle) => void;
  onGameChange?: (enabled: boolean) => void;
  onDataCleared?: () => void;
};

export function SettingsScreen({
  storage,
  onAppearanceChange,
  onGameChange,
  onDataCleared,
}: SettingsScreenProps) {
  const [tab, setTab] = useState<SettingsTabId>('general');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [usedBytes, setUsedBytes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState<0 | 1>(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);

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
        <TabsList
          aria-label="Mục cài đặt"
          className="shrink-0 gap-1 overflow-x-auto rounded-none border-b-2 border-foreground bg-card p-1.5"
        >
          {SETTINGS_TABS.map((entry) => (
            <TabsTrigger
              className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-black whitespace-nowrap data-active:bg-primary data-active:text-primary-foreground"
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
            loadFailed ? (
              <div className="flex flex-col items-start gap-2" role="alert">
                <p className="font-bold text-destructive">
                  Không đọc được cài đặt trên máy.
                </p>
                <Button
                  className="min-h-11 px-3"
                  onClick={() => {
                    setLoadFailed(false);
                    setLoadNonce((n) => n + 1);
                  }}
                  type="button"
                  variant="outline"
                >
                  Thử lại
                </Button>
              </div>
            ) : (
              <p className="font-bold text-muted-foreground">Đang tải cài đặt…</p>
            )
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
          (entry) => (
            <TabsContent
              className="min-h-0 flex-1 overflow-y-auto px-4 py-3"
              key={entry.id}
              value={entry.id}
            >
              <Placeholder
                tab={entry.id as Exclude<SettingsTabId, 'general'>}
              />
            </TabsContent>
          ),
        )}
      </Tabs>
    </main>
  );
}

function Placeholder({ tab }: { tab: Exclude<SettingsTabId, 'general'> }) {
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
