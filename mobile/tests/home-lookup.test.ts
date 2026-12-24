// @vitest-environment happy-dom
/**
 * Home header entry (#184 follow-up, mobile spec §6.2): the Tra từ button
 * shows only while lookup is on and opens an empty, focused lookup sheet;
 * the Hỏi AI button shows only while `/btw` is on (locked hint when
 * unconfigured); `/btw …` typed in the sheet routes to the quick chat.
 * The mobile PreferenceToggle wrapper keeps the Bật/Tắt button at a ≥44pt
 * height (owner request).
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
vi.mock('@/platform/native-http', () => ({
  nativeFetch: vi.fn(async () => {
    throw new Error('no network in test');
  }),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));

import { HomeScreen } from '@/screens/Home';
import { PreferenceToggle } from '@/screens/PreferenceToggle';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

function fakeStorage(
  settingsOverrides: Record<string, unknown> = {},
  aiKey: string | null = null,
) {
  const settings = {
    lookupEnabled: true,
    translationEnabled: true,
    translationSource: 'auto',
    preferAiOverOnDevice: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    aiTtsEnabled: false,
    aiTtsVoice: 'Kore',
    aiTtsModel: 'gemini-3.8-flash-lite-tts',
    aiBtwEnabled: false,
    aiBtwSystemPrompt: '',
    practiceMode: 'watch',
    ...settingsOverrides,
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getVideo: vi.fn(async () => null),
    getProgress: vi.fn(async () => null),
    getAiKey: vi.fn(async () => aiKey),
  } as never;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
}

async function renderHome(storage: never): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(HomeScreen, {
        storage,
        onOpenPlayer: () => undefined,
      }),
    );
  });
  await settle();
  return container;
}

function byLabel(container: HTMLElement, selector: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(`[aria-label${selector}]`);
}

async function click(element: HTMLElement | null): Promise<void> {
  expect(element).not.toBeNull();
  await act(async () => {
    element?.click();
  });
  await settle();
}

async function typeAndSubmit(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    input
      .closest('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await settle();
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

describe('Home header entry', () => {
  it('has one input only: no separate lookup row', async () => {
    const container = await renderHome(fakeStorage({ aiBtwEnabled: true }));
    expect(container.querySelectorAll('input')).toHaveLength(1);
  });

  it('Tra từ opens an empty lookup sheet with the input focused', async () => {
    const container = await renderHome(fakeStorage());
    const trigger = byLabel(container, '="Tra từ/câu"');
    expect(trigger?.className).toContain('size-11');
    await click(trigger);

    const input = byLabel(container, '="Từ hoặc cụm cần tra"');
    expect((input as HTMLInputElement | null)?.value).toBe('');
    expect(document.activeElement).toBe(input);

    // Closing hands focus back to the header button.
    await click(byLabel(container, '="Đóng"'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(document.activeElement).toBe(trigger);
  });

  it('shows the locked /btw hint when /btw is on but unconfigured', async () => {
    const container = await renderHome(fakeStorage({ aiBtwEnabled: true }));
    const button = byLabel(container, '^="Hỏi AI nhanh"');
    expect(button?.getAttribute('aria-disabled')).toBe('true');
    expect(button?.className).toContain('size-11');
    await click(button);
    expect(container.textContent).toContain('Chưa cấu hình');
  });

  it('hides the /btw entry entirely while aiBtwEnabled is off (owner 2026-12-13)', async () => {
    const container = await renderHome(fakeStorage());
    expect(byLabel(container, '^="Hỏi AI nhanh"')).toBeNull();
    expect(byLabel(container, '="Tra từ/câu"')).not.toBeNull();
  });

  it('hides Tra từ while lookup is off', async () => {
    const container = await renderHome(fakeStorage({ lookupEnabled: false }));
    expect(byLabel(container, '="Tra từ/câu"')).toBeNull();
    expect(byLabel(container, '^="Hỏi AI nhanh"')).toBeNull();
  });

  it('lookup off + /btw on: Hỏi AI opens the quick chat (#184 review)', async () => {
    const container = await renderHome(
      fakeStorage({ lookupEnabled: false, aiBtwEnabled: true }, 'key'),
    );
    expect(byLabel(container, '="Tra từ/câu"')).toBeNull();
    await click(byLabel(container, '="Hỏi AI nhanh (/btw)"'));
    expect(container.textContent).toContain('không kèm video');
  });

  it('`/btw …` typed in the lookup sheet routes to the quick chat', async () => {
    const container = await renderHome(
      fakeStorage({ aiBtwEnabled: true }, 'key'),
    );
    await click(byLabel(container, '="Tra từ/câu"'));
    await typeAndSubmit(
      byLabel(container, '="Từ hoặc cụm cần tra"') as HTMLInputElement,
      '/btw what is a riff',
    );
    expect(byLabel(container, '="Từ hoặc cụm cần tra"')).toBeNull();
    expect(container.textContent).toContain('không kèm video');
  });
});

describe('mobile PreferenceToggle', () => {
  it('raises the Bật/Tắt button to a 44pt target', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(
        createElement(PreferenceToggle, {
          label: 'Bật /btw hỏi AI',
          checked: false,
          onChange: () => undefined,
        }),
      );
    });
    const button = container.querySelector('button');
    expect(button?.textContent).toBe('Tắt');
    expect(button?.className).toContain('h-11');
  });
});
