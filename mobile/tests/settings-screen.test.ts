// @vitest-environment happy-dom
/**
 * Cài đặt (mobile spec §6.7, 2026-12-24): a page title, a switch per
 * preference, the five skins in one row, short hints that keep every
 * privacy fact, and the `/btw` prompt only while `/btw` is on.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SETTINGS, type Settings } from '@riff/lib/storage';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: vi.fn(async () => {
    throw new Error('no network in test');
  }),
}));
vi.mock('@/platform/vi-translation', () => ({
  clearViTranslationCaches: vi.fn(async () => undefined),
  clearViTranslationCacheForVideo: vi.fn(async () => undefined),
}));
vi.mock('@/platform/background-audio', () => ({
  requestBackgroundAudioNotificationPermission: vi.fn(async () => true),
}));
vi.mock('@/platform/gemini-live', () => ({
  probeGeminiKey: vi.fn(async () => 'missing'),
}));
vi.mock('@/platform/mic-permission', () => ({
  checkMicPermission: vi.fn(async () => 'prompt'),
}));
vi.mock('@/platform/speech-engine', () => ({
  osSpeechAvailability: vi.fn(async () => ({ available: true })),
}));
const tinyasr = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    snapshot: { status: 'missing', progress: 0, error: null } as {
      status: 'checking' | 'missing' | 'downloading' | 'ready' | 'error';
      progress: number;
      error: string | null;
    },
    download: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    probe: vi.fn(async () => undefined),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return tinyasr.snapshot;
    },
  };
});
vi.mock('@/platform/tinyasr-model', () => ({
  getTinyasrModelController: () => tinyasr,
}));

import { probeGeminiKey } from '@/platform/gemini-live';
import { nativeFetch } from '@/platform/native-http';
import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import { SettingsScreen } from '@/screens/Settings';
import { mobileSubtitleBelowAutoHex } from '@/state/subtitle-overlay';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

function fakeStorage(
  overrides: Partial<Settings> = {},
  keys: Record<string, string> = {},
) {
  let settings: Settings = { ...DEFAULT_SETTINGS, ...overrides };
  const storage = {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    updateSettings: vi.fn(async (patch: Partial<Settings>) => {
      settings = { ...settings, ...patch };
    }),
    getBytesInUse: vi.fn(async () => 1024),
    getDictationGame: vi.fn(async () => null),
    getAiKey: vi.fn(async (provider: string) => keys[provider] ?? null),
    setAiKey: vi.fn(async (provider: string, key: string | null) => {
      if (key === null) delete keys[provider];
      else keys[provider] = key;
    }),
  };
  return storage;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function mount(element: ReturnType<typeof createElement>) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(element);
  });
  await settle();
  return container;
}

async function renderSettings(storage = fakeStorage()) {
  return mount(
    createElement(SettingsScreen, { storage: storage as never }),
  );
}

async function click(element: Element | null | undefined) {
  expect(element ?? null).not.toBeNull();
  await act(async () => {
    (element as HTMLElement).click();
  });
  await settle();
}

function switchFor(container: HTMLElement, label: string) {
  return (
    [...container.querySelectorAll<HTMLElement>('[role="switch"]')].find(
      (control) =>
        document.getElementById(control.getAttribute('aria-labelledby') ?? '')
          ?.textContent === label,
    ) ?? null
  );
}

function tab(container: HTMLElement, label: string) {
  return [...container.querySelectorAll('[role="tab"]')].find(
    (node) => node.textContent === label,
  );
}

async function type(input: HTMLInputElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('mobile PreferenceToggle', () => {
  async function renderToggle(
    checked: boolean,
    onChange: (next: boolean) => void = () => undefined,
    hint?: string,
  ) {
    return mount(
      createElement(PreferenceToggle, {
        label: 'Tự cuộn transcript',
        hint,
        checked,
        onChange,
      }),
    );
  }

  it('is a switch named by the label, described by the hint', async () => {
    const container = await renderToggle(true, undefined, 'Cuộn theo câu.');
    const control = switchFor(container, 'Tự cuộn transcript');
    expect(control?.getAttribute('aria-checked')).toBe('true');
    const describedBy = control?.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Cuộn theo câu.',
    );
    expect(container.textContent).not.toContain('Bật');
  });

  it('has no description without a hint and reports unchecked', async () => {
    const container = await renderToggle(false);
    const control = switchFor(container, 'Tự cuộn transcript');
    expect(control?.getAttribute('aria-checked')).toBe('false');
    expect(control?.hasAttribute('aria-describedby')).toBe(false);
  });

  it('keeps the off track quiet, with its border', async () => {
    const container = await renderToggle(false);
    const track = switchFor(container, 'Tự cuộn transcript')?.className ?? '';
    expect(track).toContain('data-unchecked:bg-muted');
    expect(track).toContain('dark:data-unchecked:bg-muted');
    expect(track).not.toContain('bg-input');
    expect(track).toContain('data-unchecked:border-foreground/40');
  });

  it('toggles from the switch and from the text of its ≥44pt row', async () => {
    const onChange = vi.fn();
    const container = await renderToggle(false, onChange, 'Cuộn theo câu.');
    const row = container.querySelector('label');
    expect(row?.className).toContain('min-h-11');
    await click(switchFor(container, 'Tự cuộn transcript'));
    await click(row?.querySelector('span'));
    expect(onChange.mock.calls.map(([next]) => next)).toEqual([true, true]);
  });
});

describe('Cài đặt layout', () => {
  it('titles the page like the other tabs, tabs on the 16px gutter', async () => {
    const container = await renderSettings();
    const title = container.querySelector('h1');
    expect(title?.textContent).toBe('Cài đặt');
    expect(title?.className).toContain('comic-title');
    expect(title?.className).toContain('text-2xl');
    expect(
      container.querySelector('[role="tablist"]')?.className,
    ).toContain('mx-4');
  });

  it('puts the five skins in one row of equal columns', async () => {
    const container = await renderSettings();
    const group = container.querySelector('[aria-label="Kiểu giao diện"]');
    expect(group?.className).toContain('grid-cols-5');
    const items = [...(group?.querySelectorAll('button') ?? [])];
    expect(items).toHaveLength(5);
    for (const item of items) {
      expect(item.className).toContain('min-h-11');
      expect(item.className).toContain('text-xs');
      // A long name breaks inside its cell instead of covering the next one.
      expect(item.className).toContain('whitespace-normal');
    }
    // Other segmented controls keep their layout.
    expect(
      container.querySelector('[aria-label="Chế độ sáng tối"]')?.className,
    ).not.toContain('grid-cols-5');
  });

  it('saves a preference from its switch', async () => {
    const storage = fakeStorage({ autoScroll: true });
    const container = await renderSettings(storage);
    await click(switchFor(container, 'Tự cuộn transcript'));
    expect(storage.updateSettings).toHaveBeenCalledWith({ autoScroll: false });
    expect(
      switchFor(container, 'Tự cuộn transcript')?.getAttribute('aria-checked'),
    ).toBe('false');
  });

  it('keeps Tự chuyển video off until asked, and says what it asks for', async () => {
    const storage = fakeStorage();
    const container = await renderSettings(storage);
    const toggle = () => switchFor(container, 'Tự chuyển video');
    expect(toggle()?.getAttribute('aria-checked')).toBe('false');
    expect(container.textContent).toContain(
      'Hết video ở Xem thì phát video kế tiếp của playlist hoặc kênh; app tự hỏi YouTube danh sách và video đó.',
    );

    await click(toggle());

    expect(storage.updateSettings).toHaveBeenCalledWith({ autoNext: true });
    expect(toggle()?.getAttribute('aria-checked')).toBe('true');
  });

  it('uses the short hints', async () => {
    const container = await renderSettings();
    for (const hint of [
      'Video dừng khi mở kết quả tra từ và phát tiếp khi đóng.',
      'Video ở Xem vẫn ra tiếng khi ẩn app hoặc khoá máy.',
      'Tiếng có thể lệch phụ đề một hai từ: thiếu hay thừa ở đầu/cuối câu không tính lỗi.',
      'Chép câu để đi hành trình Tây Du Ký. Tắt sẽ ẩn tab Hành trình, hồ sơ vẫn giữ.',
    ]) {
      expect(container.textContent).toContain(hint);
    }
  });

  it('says where /btw can be typed', async () => {
    const container = await renderSettings();
    await click(tab(container, 'AI'));
    expect(container.textContent).toContain(
      'gõ /btw ở ô tìm trên màn Học hoặc trong sheet Tra từ',
    );
  });

  it('shows the /btw prompt field only while /btw is on', async () => {
    const storage = fakeStorage({
      aiBtwEnabled: false,
      aiBtwSystemPrompt: 'Trả lời ngắn.',
    });
    const container = await renderSettings(storage);
    await click(tab(container, 'AI'));
    expect(container.textContent).not.toContain('System prompt /btw');

    await click(switchFor(container, 'Bật /btw hỏi AI'));
    expect(container.textContent).toContain('System prompt /btw');
    expect(container.querySelector('textarea')?.value).toBe('Trả lời ngắn.');

    await click(switchFor(container, 'Bật /btw hỏi AI'));
    expect(container.querySelector('textarea')).toBeNull();
    // Hiding the field never writes the prompt.
    expect(storage.updateSettings.mock.calls).toEqual([
      [{ aiBtwEnabled: true }],
      [{ aiBtwEnabled: false }],
    ]);
  });

  it('stacks the Tàng Kinh Các count between its title and hint', async () => {
    const storage = {
      ...fakeStorage(),
      getDictationGame: vi.fn(async () => ({
        journey: { scriptures: ['chapter-1'], ngos: ['ngo-1', 'ngo-2'] },
      })),
    };
    const container = await mount(
      createElement(SettingsScreen, {
        storage: storage as never,
        onOpenLibrary: vi.fn(),
      }),
    );
    const row = [...container.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Tàng Kinh Các'),
    );
    const count = row?.querySelector('[aria-live="polite"]');
    expect(count?.textContent).toMatch(/1\/27 trang.*2\/243 ngộ/);
    // One text column, so the count never takes width from the words.
    expect(count?.previousElementSibling?.textContent).toBe('Tàng Kinh Các');
    expect(count?.nextElementSibling?.textContent).toContain('Đọc trang kinh');
  });
});

describe('Cài đặt → Hiển thị → Phụ đề', () => {
  it('defaults to the below-video row and switches placement', async () => {
    const storage = fakeStorage();
    const container = await renderSettings(storage);
    await click(tab(container, 'Hiển thị'));

    const belowPreview = container.querySelector<HTMLElement>(
      '[aria-label="Xem trước thanh phụ đề dưới video"]',
    );
    expect(belowPreview).not.toBeNull();
    // The below row preview follows the app palette, not YouTube colors:
    // the row is transparent over the theme background (dots + skin lines).
    expect(belowPreview!.classList.contains('bg-background')).toBe(true);
    expect(belowPreview!.getAttribute('data-skin-surface')).toBe('');
    expect(
      [...belowPreview!.querySelectorAll<HTMLElement>('div')].some(
        (node) => node.style.background === 'transparent',
      ),
    ).toBe(true);
    expect(container.textContent).toContain(
      'Thanh riêng ngay dưới khung video, theo nền và theme app.',
    );
    expect(container.textContent).toContain(
      'Tự động: overlay trong suốt, thanh dưới theo nền app.',
    );
    const lines = [...belowPreview!.querySelectorAll<HTMLElement>('p')];
    expect(lines[0]?.style.color).toBe('var(--foreground)');
    expect(lines[1]?.textContent).toContain('Chim dậy sớm');
    const placement = container.querySelector('[aria-label="Vị trí phụ đề"]');
    expect(placement?.textContent).toContain('Trong video');
    expect(placement?.textContent).toContain('Dưới video');
    const inVideo = [...(placement?.querySelectorAll('button') ?? [])].find(
      (node) => node.textContent?.trim() === 'Trong video',
    );
    await click(inVideo);

    expect(storage.updateSettings).toHaveBeenCalledWith({
      pageSubtitleInVideo: true,
    });
    expect(
      container.querySelector('[aria-label="Xem trước phụ đề trong video"]'),
    ).not.toBeNull();
    // The style groups collapse into summaries by default.
    expect(container.textContent).toContain('Tiếng Anh');
    expect(container.textContent).toContain('Tiếng Việt');
    expect(container.textContent).toContain('Nền');
    expect(container.textContent).toContain('Inter · 700 · Thường · 100%');
    expect(container.textContent).toContain('Inter · 500 · Nghiêng · 100%');
  });

  it('seeds the below-row auto → custom colour from the app ink, not YouTube colours', async () => {
    const storage = fakeStorage();
    const container = await renderSettings(storage);
    await click(tab(container, 'Hiển thị'));
    const group = container.querySelector(
      '[aria-label="Màu chữ Tiếng Anh: tự động hoặc tuỳ chỉnh"]',
    );
    const custom = [...(group?.querySelectorAll('button') ?? [])].find(
      (node) => node.textContent?.trim() === 'Tuỳ chỉnh',
    );
    expect(custom).toBeDefined();
    await click(custom);

    const patch = storage.updateSettings.mock.calls
      .map(([value]) => value as { pageSubtitleStyle?: { en: { color: string } } })
      .find((value) => value.pageSubtitleStyle !== undefined);
    expect(patch?.pageSubtitleStyle?.en.color).toBe(
      mobileSubtitleBelowAutoHex('en', 'light'),
    );
    expect(patch?.pageSubtitleStyle?.en.color).not.toBe('#0f0f0f');
  });
});

describe('Cài đặt → Hiển thị → Transcript', () => {
  it('shows the preview, both collapsible cards and saves font changes', async () => {
    const storage = fakeStorage();
    const container = await renderSettings(storage);
    await click(tab(container, 'Hiển thị'));

    expect(
      container.querySelector('[aria-label="Xem trước kiểu chữ transcript"]'),
    ).not.toBeNull();
    const enPreview = container.querySelector<HTMLElement>(
      '[data-transcript-preview="en"]',
    );
    const viPreview = container.querySelector<HTMLElement>(
      '[data-transcript-preview="vi"]',
    );
    expect(enPreview?.style.fontWeight).toBe('700');
    expect(viPreview?.style.fontStyle).toBe('italic');
    expect(
      container.querySelector('[aria-label="Kiểu chữ transcript Tiếng Anh"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Kiểu chữ transcript Tiếng Việt"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain('Inter · 700 · Thường · 100%');
    expect(container.textContent).toContain('Inter · 500 · Nghiêng · 100%');
    expect(container.textContent).toContain('Khôi phục tất cả');

    const italic = container.querySelector<HTMLButtonElement>(
      '[aria-label="Chữ nghiêng transcript Tiếng Anh"]',
    );
    expect(italic).not.toBeNull();
    await click(italic);
    expect(storage.updateSettings).toHaveBeenCalledWith({
      transcriptStyle: {
        en: {
          fontFamily: 'inter',
          fontWeight: 700,
          italic: true,
          sizePercent: 100,
        },
        vi: {
          fontFamily: 'inter',
          fontWeight: 500,
          italic: true,
          sizePercent: 100,
        },
      },
    });
  });
});

describe('switching the AI provider', () => {
  const chooseProvider = async (name: string) => {
    await click(document.querySelector('[aria-label="AI provider"]'));
    await click(
      [...document.querySelectorAll('[role="option"]')].find(
        (option) => option.textContent?.trim() === name,
      ),
    );
  };

  it('draws the key and model fields once, however often the tab redraws', async () => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      const container = await renderSettings();
      await click(tab(container, 'AI'));
      await click(tab(container, 'Hiển thị'));
      await click(tab(container, 'AI'));

      expect(
        container.querySelectorAll('[aria-label="API key Google Gemini"]'),
      ).toHaveLength(1);
      expect(
        container.querySelectorAll('[aria-label="AI model"]'),
      ).toHaveLength(1);
      expect(
        consoleError.mock.calls.filter(([text]) =>
          String(text).includes('same key'),
        ),
      ).toEqual([]);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('keeps the keyboard from rewriting an endpoint, key or model id', async () => {
    const container = await renderSettings();
    await click(tab(container, 'AI'));
    await chooseProvider('Tự cấu hình (OpenAI-compatible)');

    const inputs = [
      ...container.querySelectorAll<HTMLInputElement>('input[placeholder]'),
    ];
    expect(inputs).toHaveLength(3);
    for (const input of inputs) {
      expect(input.getAttribute('autocapitalize')).toBe('none');
      expect(input.getAttribute('autocorrect')).toBe('off');
    }
  });

  it('never carries a half-typed key over to the next provider', async () => {
    const container = await renderSettings();
    await click(tab(container, 'AI'));
    const keyInput = () =>
      container.querySelector<HTMLInputElement>('input[aria-label^="API key"]')!;
    await type(keyInput(), 'half-a-key');
    expect(keyInput().value).toBe('half-a-key');

    await chooseProvider('OpenCode Go');

    expect(keyInput().getAttribute('aria-label')).toBe('API key OpenCode Go');
    expect(keyInput().value).toBe('');
  });

  const lesson = {
    aiLessonModel: 'gemini-4-hydrogen',
    aiLessonEffort: 'low',
  };

  it.each([
    ['', { aiLessonModel: '', aiLessonEffort: '' }],
    ['gemini', lesson],
  ])('with lesson provider %j leaves the lesson at %j', async (aiLessonProvider, expected) => {
    const storage = fakeStorage({ aiLessonProvider, ...lesson });
    const container = await renderSettings(storage);
    await click(tab(container, 'AI'));

    await chooseProvider('OpenCode Go');

    expect(storage.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ aiProvider: 'opencode-go' }),
    );
    expect((await storage.getIndex()).settings).toMatchObject(expected);
  });
});

describe('the TinyASR card of Luyện tập', () => {
  beforeEach(() => {
    tinyasr.snapshot = { status: 'missing', progress: 0, error: null };
    tinyasr.download.mockClear();
    tinyasr.remove.mockClear();
  });
  afterEach(() => {
    tinyasr.snapshot = { status: 'missing', progress: 0, error: null };
  });

  it('downloads only on the explicit button or toggle and persists the switch', async () => {
    const storage = fakeStorage();
    const container = await renderSettings(storage);
    await click(tab(container, 'Luyện tập'));

    expect(container.textContent).toContain('TinyASR');
    expect(container.textContent).toContain('Chưa tải model');
    expect(container.textContent).toContain('TinyASR (Apache 2.0) · Silero VAD (MIT)');
    expect(tinyasr.download).not.toHaveBeenCalled();
    expect(storage.updateSettings).not.toHaveBeenCalled();

    const downloadButton = [...container.querySelectorAll('button')].find(
      (node) => node.textContent?.includes('Tải model TinyASR'),
    );
    await click(downloadButton);
    expect(tinyasr.download).toHaveBeenCalledTimes(1);
    expect(storage.updateSettings).not.toHaveBeenCalled();

    await click(switchFor(container, 'Dùng TinyASR'));
    expect(tinyasr.download).toHaveBeenCalledTimes(2);
    expect(storage.updateSettings).toHaveBeenCalledWith({
      aiLiveTinyasr: true,
    });
  });

  it('shows download progress and removes a cached model while turning the engine off', async () => {
    tinyasr.snapshot = { status: 'downloading', progress: 0.5, error: null };
    let container = await renderSettings(fakeStorage({ aiLiveTinyasr: true }));
    await click(tab(container, 'Luyện tập'));
    expect(container.textContent).toContain('Đang tải 50%');

    tinyasr.snapshot = { status: 'ready', progress: 1, error: null };
    const storage = fakeStorage({ aiLiveTinyasr: true });
    container = await renderSettings(storage);
    await click(tab(container, 'Luyện tập'));
    expect(container.textContent).toContain('Đã có model');
    const removeButton = [...container.querySelectorAll('button')].find(
      (node) => node.textContent?.includes('Xoá model TinyASR'),
    );
    await click(removeButton);
    expect(tinyasr.remove).toHaveBeenCalledTimes(1);
    expect(storage.updateSettings).toHaveBeenCalledWith({
      aiLiveTinyasr: false,
    });
  });
});

describe('the Mẫu câu group of Luyện tập', () => {
  async function renderGroup(storage = fakeStorage()) {
    const container = await renderSettings(storage);
    await click(tab(container, 'Luyện tập'));
    const group = container.querySelector<HTMLElement>('#settings-lesson')!;
    return { container, group };
  }
  const labelled = (label: string) =>
    document.querySelector<HTMLInputElement>(`[aria-label="${label}"]`);
  const inGroup = (label: string) =>
    document.querySelector<HTMLInputElement>(
      `#settings-lesson [aria-label="${label}"]`,
    );
  const button = (name: string) =>
    [...document.querySelectorAll('#settings-lesson button')].find(
      (node) => node.textContent?.trim() === name,
    );
  it('comes after the pronunciation rows and says what is sent', async () => {
    const { group } = await renderGroup();

    const pane = group.closest('[data-slot="tabs-content"]');
    const text = pane?.textContent ?? '';
    expect(text.indexOf('Phát âm')).toBeLessThan(text.indexOf('Mẫu câu'));
    expect(group.parentElement?.parentElement?.textContent).toContain(
      'Mẫu câu',
    );
    expect(group.textContent).toContain(
      'Chỉ gửi khi bạn bấm tạo, thêm hoặc thử lại',
    );
  });

  it('follows the AI tab with its own model and thinking level', async () => {
    const storage = fakeStorage({}, { gemini: 'k' });
    const { group } = await renderGroup(storage);

    expect(inGroup('Provider cho Mẫu câu')!.textContent).toContain(
      'Giống tab AI',
    );
    expect(group.textContent).toContain('Đang dùng Google Gemini');
    expect(inGroup('Model cho Mẫu câu')!.textContent).toContain(
      'Gemini 3.5 Flash-Lite',
    );
    expect(group.textContent).toContain('Mức suy nghĩ');
    expect(inGroup('API key Google Gemini')).toBeNull();
    // Nothing is written by looking.
    expect(storage.updateSettings).not.toHaveBeenCalled();

    const levels = [
      ...inGroup('Mức suy nghĩ cho Mẫu câu')!.querySelectorAll('button'),
    ];
    await click(levels[0]);
    expect((await storage.getIndex()).settings.aiLessonEffort).not.toBe('');
    expect((await storage.getIndex()).settings.aiEffort).toBe(
      DEFAULT_SETTINGS.aiEffort,
    );
  });

  it('takes the key the chosen provider lacks, at touch size', async () => {
    const storage = fakeStorage();
    await renderGroup(storage);
    const probes = vi.mocked(probeGeminiKey).mock.calls.length;

    await type(inGroup('API key Google Gemini')!, 'new-key');
    expect(button('Lưu')!.className).toContain('min-h-11');
    await click(button('Lưu'));

    expect(storage.setAiKey).toHaveBeenCalledWith('gemini', 'new-key');
    expect(inGroup('API key Google Gemini')).toBeNull();
    // The Gemini box above reads the key again.
    expect(vi.mocked(probeGeminiKey).mock.calls.length).toBeGreaterThan(probes);
  });

  it('takes the endpoint here, leaving the AI tab as it was', async () => {
    const keys = { manual: 'old' };
    const storage = fakeStorage({ aiLessonProvider: 'manual' }, keys);
    const { group } = await renderGroup(storage);
    expect(inGroup('Model ID cho Mẫu câu')).toBeNull();
    expect(group.textContent).not.toContain('Dùng chung với tab AI');

    await type(inGroup('Base URL của endpoint AI')!, 'https://a.example/v1');
    await click(button('Lưu endpoint'));

    expect((await storage.getIndex()).settings).toMatchObject({
      aiManualBaseUrl: 'https://a.example/v1',
      aiProvider: DEFAULT_SETTINGS.aiProvider,
      aiModel: DEFAULT_SETTINGS.aiModel,
    });
    expect(keys.manual).toBeUndefined();
    await type(inGroup('Model ID cho Mẫu câu')!, 'qwen');
    await click(button('Dùng'));
    expect((await storage.getIndex()).settings.aiLessonModel).toBe('qwen');
  });

  it('says when the AI tab shares that endpoint', async () => {
    const { group } = await renderGroup(
      fakeStorage({
        aiProvider: 'manual',
        aiManualBaseUrl: 'http://localhost:1234/v1',
      }),
    );

    expect(inGroup('Base URL của endpoint AI')!.value).toBe(
      'http://localhost:1234/v1',
    );
    expect(group.textContent).toContain('Dùng chung với tab AI');
  });

  it('keeps the model and level names the AI tab uses', async () => {
    const container = await renderSettings(fakeStorage({}, { gemini: 'k' }));
    await click(tab(container, 'AI'));

    expect(container.textContent).toContain('Mức suy nghĩ');
    expect(container.textContent).toContain(
      'Mẫu câu chọn model riêng trong Luyện tập.',
    );
    expect(labelled('AI model')).not.toBeNull();
  });
});

describe('Usage của OpenCode Go trong tab AI', () => {
  const USAGE_URL = 'https://opencode.ai/inference/go/v1/usage';
  const fetchMock = () => vi.mocked(nativeFetch);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const catalog = {
    data: [
      {
        id: 'deepseek-v4.1-flash',
        type: 'chat',
        name: 'DeepSeek V4.1 Flash',
        capabilities: {
          reasoning: { supported: true, effort: ['low', 'high', 'max'] },
        },
      },
    ],
  };
  const usageCalls = () =>
    fetchMock().mock.calls.filter(([input]) => String(input) === USAGE_URL);
  const mockUsage = (
    handler: (call: number) => Response | Promise<Response>,
  ) => {
    let calls = 0;
    fetchMock().mockImplementation(async (input) => {
      const url = String(input);
      if (url === USAGE_URL) {
        calls += 1;
        return handler(calls);
      }
      if (url.endsWith('/models')) return json(catalog);
      throw new Error(`unexpected fetch: ${url}`);
    });
  };
  const usagePayload = () => ({
    usage: {
      rolling: {
        status: 'ok',
        percent: 12,
        resetsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      },
      weekly: {
        status: 'ok',
        percent: 34,
        resetsAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
      },
      monthly: {
        status: 'rate-limited',
        percent: 100,
        resetsAt: null,
      },
    },
  });

  beforeEach(() => {
    fetchMock().mockReset();
  });
  afterEach(() => {
    fetchMock().mockReset();
    fetchMock().mockRejectedValue(new Error('no network in test'));
  });

  const chooseProvider = async (name: string) => {
    await click(document.querySelector('[aria-label="AI provider"]'));
    await click(
      [...document.querySelectorAll('[role="option"]')].find(
        (option) => option.textContent?.trim() === name,
      ),
    );
  };

  it('shows the card only for a provider with a usage endpoint', async () => {
    mockUsage(() => {
      throw new Error('usage must not be fetched');
    });
    const container = await renderSettings(
      fakeStorage({}, { gemini: 'gemini-key' }),
    );
    await click(tab(container, 'AI'));
    expect(container.textContent).not.toContain('Usage');
    expect(container.textContent).not.toContain('Kiểm tra key');
    expect(fetchMock()).not.toHaveBeenCalled();

    await chooseProvider('OpenCode Go');
    expect(container.textContent).toContain('Usage');
    expect(container.textContent).toContain(
      'Lưu key để xem giới hạn 5 giờ, tuần và tháng của OpenCode Go.',
    );
    const check = [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Kiểm tra key',
    );
    expect(check?.hasAttribute('disabled')).toBe(true);
    expect(usageCalls()).toHaveLength(0);

    await chooseProvider('Tự cấu hình (OpenAI-compatible)');
    expect(container.textContent).not.toContain('Kiểm tra key');
    expect(container.textContent).not.toContain('Usage');
  });

  it('checks usage after switching to OpenCode Go with a saved key', async () => {
    mockUsage(() => json(usagePayload()));
    const container = await renderSettings(
      fakeStorage({}, { gemini: 'g-key', 'opencode-go': 'go-key' }),
    );
    await click(tab(container, 'AI'));
    expect(usageCalls()).toHaveLength(0);

    await chooseProvider('OpenCode Go');
    expect(usageCalls()).toHaveLength(1);
    expect(container.textContent).toContain('12%');

    await chooseProvider('Google Gemini');
    expect(container.textContent).not.toContain('Kiểm tra key');
    expect(usageCalls()).toHaveLength(1);
  });

  it('checks usage when the AI tab opens with a saved OpenCode Go key', async () => {
    mockUsage(() => json(usagePayload()));
    const container = await renderSettings(
      fakeStorage({ aiProvider: 'opencode-go' }, { 'opencode-go': 'go-key' }),
    );

    // Opening Settings on the general tab must not call the usage endpoint.
    expect(usageCalls()).toHaveLength(0);
    await click(tab(container, 'AI'));

    expect(usageCalls()).toHaveLength(1);
    expect(
      (usageCalls()[0]?.[1] as RequestInit).headers,
    ).toMatchObject({ Authorization: 'Bearer go-key' });
    expect(container.textContent).toContain('5 giờ');
    expect(container.textContent).toContain('Tuần');
    expect(container.textContent).toContain('Tháng');
    expect(container.textContent).toMatch(/12% · Đặt lại sau 1 giờ/);
    expect(container.textContent).toMatch(/34% · Đặt lại sau 1 ngày/);
    expect(
      container.querySelector('[aria-label="Đã dùng 5 giờ: 12%"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Đã dùng Tháng: 100%"]'),
    ).not.toBeNull();
  });

  it('clears usage when the key is deleted without fetching again', async () => {
    mockUsage(() => json(usagePayload()));
    const storage = fakeStorage(
      { aiProvider: 'opencode-go' },
      { 'opencode-go': 'go-key' },
    );
    const container = await renderSettings(storage);
    await click(tab(container, 'AI'));
    expect(usageCalls()).toHaveLength(1);
    expect(container.textContent).toContain('12%');

    await click(container.querySelector('[aria-label="Xoá API key"]'));

    expect(storage.setAiKey).toHaveBeenCalledWith('opencode-go', null);
    expect(usageCalls()).toHaveLength(1);
    expect(container.textContent).not.toContain('12%');
    expect(container.textContent).toContain(
      'Lưu key để xem giới hạn 5 giờ, tuần và tháng của OpenCode Go.',
    );
  });

  it('checks usage again after saving a key and after Kiểm tra key', async () => {
    mockUsage((call) =>
      call === 1
        ? json(usagePayload())
        : json({
            usage: { rolling: { status: 'ok', percent: 99, resetsAt: null } },
          }),
    );
    const storage = fakeStorage({ aiProvider: 'opencode-go' });
    const container = await renderSettings(storage);
    await click(tab(container, 'AI'));

    expect(usageCalls()).toHaveLength(0);
    const input = container.querySelector<HTMLInputElement>(
      '[aria-label="API key OpenCode Go"]',
    )!;
    await type(input, 'new-key');
    const save = [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Lưu',
    );
    await click(save);

    expect(storage.setAiKey).toHaveBeenCalledWith('opencode-go', 'new-key');
    expect(usageCalls()).toHaveLength(1);
    expect(
      (usageCalls()[0]?.[1] as RequestInit).headers,
    ).toMatchObject({ Authorization: 'Bearer new-key' });
    expect(container.textContent).toContain('12%');

    const check = [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Kiểm tra key',
    );
    await click(check);
    expect(usageCalls()).toHaveLength(2);
    expect(
      container.querySelector('[aria-label="Đã dùng 5 giờ: 99%"]'),
    ).not.toBeNull();
  });

  it('shows an auth failure and recovers from Thử lại', async () => {
    mockUsage((call) =>
      call === 1
        ? json({ error: { message: 'bad key' } }, 401)
        : json(usagePayload()),
    );
    const container = await renderSettings(
      fakeStorage({ aiProvider: 'opencode-go' }, { 'opencode-go': 'bad-key' }),
    );
    await click(tab(container, 'AI'));

    expect(container.textContent).toContain(
      'API key không hợp lệ hoặc đã bị thu hồi. Kiểm tra lại key.',
    );
    const retry = [...container.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Thử lại',
    );
    await click(retry);
    expect(usageCalls()).toHaveLength(2);
    expect(container.textContent).toContain('12%');
    expect(container.textContent).not.toContain(
      'API key không hợp lệ hoặc đã bị thu hồi.',
    );
  });
});

describe('Cài đặt opened from the Mẫu câu tab', () => {
  it('lands on the group, once, and leads back', async () => {
    let scrolls = 0;
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get: () => 0,
      set(this: HTMLElement) {
        // The tab strip scrolls itself; only the pane is of interest.
        if (this.dataset.slot === 'tabs-content') scrolls += 1;
      },
    });
    const onBack = vi.fn();
    const container = await mount(
      createElement(SettingsScreen, {
        storage: fakeStorage({}, { gemini: 'k' }) as never,
        openAtLesson: true,
        onBack,
      }),
    );

    expect(
      container.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toBe('Luyện tập');
    expect(scrolls).toBe(1);
    await click(tab(container, 'AI'));
    await click(tab(container, 'Luyện tập'));
    expect(scrolls).toBe(1);

    await click(container.querySelector('[aria-label="Quay lại"]'));
    expect(onBack).toHaveBeenCalledTimes(1);
    Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
  });

  it('has no back button on the tab of its own', async () => {
    const container = await renderSettings();

    expect(container.querySelector('[aria-label="Quay lại"]')).toBeNull();
  });
});
