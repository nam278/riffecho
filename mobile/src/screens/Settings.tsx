/**
 * Settings (mobile spec §6.7, ticket #166): five tabs in extension order.
 * Thiết lập chung owns the P1 core — theme, skin (Sổ tay/Comic), auto-scroll,
 * game toggle, edge-extras tolerance, storage usage + two-step wipe. Dịch /
 * Phụ đề / Nói / AI are crash-free shells until their phases land.
 */
import { useEffect, useState } from 'react';

import type {
  RiffStorage,
  Settings,
  ThemeMode,
  ThemeStyle,
} from '@riff/lib/storage';

import { clearAllLocalData } from '@/state/library';
import {
  SETTINGS_TAB_PLACEHOLDERS,
  SETTINGS_TABS,
  SKIN_OPTIONS,
  THEME_OPTIONS,
  effectiveSkin,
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
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [index, bytes] = await Promise.all([
        storage.getIndex().catch(() => null),
        storage.getBytesInUse().catch(() => null),
      ]);
      if (cancelled) return;
      if (index !== null) setSettings(index.settings);
      setUsedBytes(bytes);
    })();
    return () => {
      cancelled = true;
    };
  }, [storage]);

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
    void storage.updateSettings(patch).catch(() => {
      setError('Không lưu được cài đặt. Thử lại sau ít phút.');
    });
  };

  const wipeAll = async () => {
    try {
      await clearAllLocalData();
      const index = await storage.getIndex().catch(() => null);
      if (index !== null) setSettings(index.settings);
      setUsedBytes(await storage.getBytesInUse().catch(() => null));
      setConfirmStep(0);
      setCleared(true);
      onDataCleared?.();
    } catch {
      setError('Không xoá được dữ liệu. Thử lại sau ít phút.');
    }
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div
        aria-label="Mục cài đặt"
        className="flex shrink-0 gap-1 overflow-x-auto border-b-2 border-stone-800 bg-white p-1.5 dark:border-stone-600 dark:bg-stone-900"
        role="tablist"
      >
        {SETTINGS_TABS.map((entry) => (
          <button
            aria-selected={tab === entry.id}
            className={`min-h-[44px] shrink-0 rounded-lg px-3 text-sm font-black whitespace-nowrap ${
              tab === entry.id
                ? 'bg-stone-900 text-white dark:bg-amber-300 dark:text-stone-900'
                : 'bg-stone-100 dark:bg-stone-800'
            }`}
            key={entry.id}
            onClick={() => setTab(entry.id)}
            role="tab"
            type="button"
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {error !== null ? (
          <p className="mb-3 font-bold text-red-700 dark:text-red-400" role="alert">
            {error}
          </p>
        ) : null}

        {tab === 'general' ? (
          settings === null ? (
            <p className="font-bold text-stone-500">Đang tải cài đặt…</p>
          ) : (
            <div className="flex flex-col gap-5">
              <section>
                <h2 className="mb-2 text-sm font-black tracking-wide uppercase">
                  Giao diện
                </h2>
                <Field label="Chủ đề màu">
                  <Segmented
                    onChange={(value) => patchSettings({ theme: value })}
                    options={THEME_OPTIONS}
                    value={settings.theme}
                  />
                </Field>
                <Field label="Giao diện (skin)">
                  <Segmented
                    onChange={(value) =>
                      patchSettings({ themeStyle: value })
                    }
                    options={SKIN_OPTIONS}
                    value={effectiveSkin(settings.themeStyle)}
                  />
                </Field>
              </section>

              <section>
                <h2 className="mb-2 text-sm font-black tracking-wide uppercase">
                  Học
                </h2>
                <ToggleRow
                  checked={settings.autoScroll}
                  hint="Khi xem, danh sách phụ đề tự cuộn theo câu đang phát."
                  label="Tự cuộn transcript"
                  onChange={(checked) => patchSettings({ autoScroll: checked })}
                />
                <ToggleRow
                  checked={settings.dictationGame}
                  hint="Tắt để ẩn tab Hành trình."
                  label="Trò chơi Tây Du Ký"
                  onChange={(checked) =>
                    patchSettings({ dictationGame: checked })
                  }
                />
                <ToggleRow
                  checked={settings.dictationIgnoreEdgeExtras}
                  hint="Chấp nhận từ nghe lẫn từ câu kề bên khi kiểm tra nghe chép."
                  label="Bỏ qua từ thừa đầu/cuối câu"
                  onChange={(checked) =>
                    patchSettings({ dictationIgnoreEdgeExtras: checked })
                  }
                />
              </section>

              <section>
                <h2 className="mb-2 text-sm font-black tracking-wide uppercase">
                  Dữ liệu trên máy
                </h2>
                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <span className="font-bold">Dung lượng đã dùng</span>
                  <span className="font-black tabular-nums">
                    {formatBytes(usedBytes)}
                  </span>
                </div>
                {cleared ? (
                  <p className="mb-2 text-sm font-bold text-stone-500" role="status">
                    Đã xoá toàn bộ dữ liệu. Cài đặt đã về mặc định.
                  </p>
                ) : null}
                {confirmStep === 0 ? (
                  <button
                    className="min-h-[44px] w-full rounded-lg border-2 border-red-700 bg-white px-3 font-black text-red-700 dark:border-red-400 dark:bg-stone-900 dark:text-red-400"
                    onClick={() => setConfirmStep(1)}
                    type="button"
                  >
                    Xoá toàn bộ dữ liệu
                  </button>
                ) : (
                  <div className="flex flex-col gap-2" role="alert">
                    <p className="text-sm leading-snug font-bold">
                      Xoá hết video, tiến độ, cài đặt và trò chơi trên máy này?
                      Thao tác này không thể hoàn tác.
                    </p>
                    <div className="flex gap-2">
                      <button
                        className="min-h-[44px] flex-1 rounded-lg border-2 border-red-700 bg-red-700 px-3 font-black text-white"
                        onClick={() => void wipeAll()}
                        type="button"
                      >
                        Xoá vĩnh viễn
                      </button>
                      <button
                        className="min-h-[44px] flex-1 rounded-lg border-2 border-stone-800 bg-white px-3 font-black dark:border-stone-600 dark:bg-stone-900"
                        onClick={() => setConfirmStep(0)}
                        type="button"
                      >
                        Huỷ
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )
        ) : (
          <Placeholder tab={tab} />
        )}
      </div>
    </main>
  );
}

function Placeholder({ tab }: { tab: Exclude<SettingsTabId, 'general'> }) {
  const copy = SETTINGS_TAB_PLACEHOLDERS[tab];
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <h2 className="text-xl font-black">{copy.title}</h2>
      <p className="text-sm text-stone-500">{copy.description}</p>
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
    <div className="mb-3">
      <p className="mb-1.5 font-bold">{label}</p>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex gap-1.5" role="group">
      {options.map((option) => (
        <button
          aria-pressed={value === option.value}
          className={`min-h-[44px] flex-1 rounded-lg border-2 border-stone-800 px-2 text-sm font-black dark:border-stone-600 ${
            value === option.value
              ? 'bg-stone-900 text-white dark:bg-amber-300 dark:text-stone-900'
              : 'bg-white dark:bg-stone-900'
          }`}
          key={option.value}
          onClick={() => onChange(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="font-bold">{label}</p>
        <p className="text-xs leading-snug text-stone-500">{hint}</p>
      </div>
      <button
        aria-checked={checked}
        aria-label={label}
        className={`flex h-8 w-14 shrink-0 items-center rounded-full border-2 border-stone-800 px-0.5 dark:border-stone-500 ${
          checked ? 'justify-end bg-amber-300' : 'justify-start bg-white dark:bg-stone-900'
        }`}
        onClick={() => onChange(!checked)}
        role="switch"
        type="button"
      >
        <span className="h-5 w-5 rounded-full bg-stone-900 dark:bg-stone-100" />
      </button>
    </div>
  );
}
