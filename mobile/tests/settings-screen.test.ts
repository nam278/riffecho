// @vitest-environment happy-dom
/**
 * Cài đặt (mobile spec §6.7, 2026-12-24): a page title, a switch per
 * preference, the five skins in one row, short hints that keep every
 * privacy fact, and the `/btw` prompt only while `/btw` is on.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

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
  osSpeechAvailability: vi.fn(async () => 'available'),
}));

import { PreferenceToggle } from '@riff/components/PreferenceToggle';
import { SettingsScreen } from '@/screens/Settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

function fakeStorage(overrides: Partial<Settings> = {}) {
  let settings: Settings = { ...DEFAULT_SETTINGS, ...overrides };
  const storage = {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    updateSettings: vi.fn(async (patch: Partial<Settings>) => {
      settings = { ...settings, ...patch };
    }),
    getBytesInUse: vi.fn(async () => 1024),
    getDictationGame: vi.fn(async () => null),
    getAiKey: vi.fn(async () => null),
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

describe('switching the AI provider', () => {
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

    await click(document.querySelector('[aria-label="AI provider"]'));
    await click(
      [...document.querySelectorAll('[role="option"]')].find(
        (option) => option.textContent?.trim() === 'OpenCode Go',
      ),
    );

    expect(storage.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({ aiProvider: 'opencode-go' }),
    );
    expect((await storage.getIndex()).settings).toMatchObject(expected);
  });
});
