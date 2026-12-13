// @vitest-environment happy-dom
/**
 * Home lookup + quick `/btw` entry (#184 follow-up): the tra từ/câu
 * row renders only while lookup is enabled, the Hỏi AI button shows
 * its locked hint instead of opening anything while `/btw` is off,
 * and the mobile PreferenceToggle wrapper keeps the Bật/Tắt button
 * at a ≥44pt height (owner request).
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

function fakeStorage(settingsOverrides: Record<string, unknown> = {}) {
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
    getAiKey: vi.fn(async () => null),
  } as never;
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
  for (let i = 0; i < 40; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    if (container.querySelector('[aria-label="Từ hoặc câu cần tra"]') !== null) break;
    if (container.querySelector('h1') !== null && i > 5 && container.textContent?.includes('Chưa có video')) break;
  }
  return container;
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

describe('Home lookup entry', () => {
  it('shows the tra từ/câu row and the locked /btw hint when /btw is on but unconfigured', async () => {
    const container = await renderHome(
      fakeStorage({ aiBtwEnabled: true }),
    );
    expect(
      container.querySelector('[aria-label="Từ hoặc câu cần tra"]'),
    ).not.toBeNull();

    const btwButton = container.querySelector(
      '[aria-label^="Hỏi AI nhanh"]',
    ) as HTMLElement | null;
    expect(btwButton).not.toBeNull();
    await act(async () => {
      btwButton?.click();
    });
    expect(container.textContent).toContain('Chưa cấu hình');
  });

  it('hides the /btw entry entirely while aiBtwEnabled is off (owner 2026-12-13)', async () => {
    const container = await renderHome(fakeStorage());
    const input = container.querySelector<HTMLInputElement>(
      '[aria-label="Từ hoặc câu cần tra"]',
    );
    expect(input).not.toBeNull();
    expect(input?.getAttribute('placeholder')).not.toContain('/btw');
    expect(
      container.querySelector('[aria-label^="Hỏi AI nhanh"]'),
    ).toBeNull();
  });

  it('hides the row when lookupEnabled is off', async () => {
    const container = await renderHome(
      fakeStorage({ lookupEnabled: false }),
    );
    expect(
      container.querySelector('[aria-label="Từ hoặc câu cần tra"]'),
    ).toBeNull();
  });

  it('lookup off + /btw on: row stays for quick chat, Tra hides (#184 review)', async () => {
    const container = await renderHome(
      fakeStorage({ lookupEnabled: false, aiBtwEnabled: true }),
    );
    expect(
      container.querySelector('[aria-label="Từ hoặc câu cần tra"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Tra từ/câu"]'),
    ).toBeNull();
    expect(
      container.querySelector('[aria-label^="Hỏi AI nhanh"]'),
    ).not.toBeNull();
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
