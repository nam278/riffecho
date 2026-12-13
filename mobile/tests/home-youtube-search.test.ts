// @vitest-environment happy-dom
/**
 * Home YouTube search (#209): the search row + external home link render on
 * Home, submitting shows result cards, and tapping a card opens the Player
 * through the same caption-validating flow as the paste-link box.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/storage', () => ({
  mobileStorageArea: { remove: vi.fn(async () => undefined) },
}));
const nativeFetchMock = vi.fn(
  async (..._args: unknown[]): Promise<unknown> => {
    throw new Error('no network in test');
  },
);
vi.mock('@/platform/native-http', () => ({
  nativeFetch: (...args: unknown[]) => nativeFetchMock(...args),
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));
const loadCaptionsMock = vi.fn(async () => ({
  ok: true as const,
  video: { id: 'abc123XYZ-_' },
  cached: false,
}));
vi.mock('@/platform/captions', () => ({
  loadCaptions: (...args: unknown[]) =>
    loadCaptionsMock(...(args as [])),
}));

import { HomeScreen } from '@/screens/Home';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

const SEARCH_FIXTURE = {
  contents: {
    item: {
      videoRenderer: {
        videoId: 'abc123XYZ-_',
        title: { runs: [{ text: 'Learn English Speaking' }] },
        ownerText: { runs: [{ text: 'English Class' }] },
        lengthText: { simpleText: '8:38' },
        viewCountText: { simpleText: '319,708 views' },
        thumbnail: {
          thumbnails: [{ url: 'https://i.ytimg.com/vi/abc123XYZ-_/mqdefault.jpg' }],
        },
      },
    },
  },
};

function fakeStorage() {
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
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getVideo: vi.fn(async () => null),
    getProgress: vi.fn(async () => null),
    getAiKey: vi.fn(async () => null),
    enqueueProgress: vi.fn(),
    flush: vi.fn(async () => undefined),
  } as never;
}

async function renderHome(onOpenPlayer: (id: string, mode: string) => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(HomeScreen, {
        storage: fakeStorage(),
        onOpenPlayer: onOpenPlayer as never,
      }),
    );
  });
  for (let i = 0; i < 40; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    if (container.querySelector('[aria-label="Link YouTube"]') !== null) break;
  }
  return container;
}

async function typeAndSubmit(container: HTMLElement, label: string, text: string) {
  const input = container.querySelector<HTMLInputElement>(
    `[aria-label="${label}"]`,
  );
  expect(input).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input as HTMLInputElement),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const form = input?.closest('form');
  await act(async () => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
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
  vi.clearAllMocks();
});

describe('Home YouTube search', () => {
  it('renders the search row and the external YouTube home link', async () => {
    const container = await renderHome(() => undefined);
    expect(
      container.querySelector('[aria-label="Từ khoá tìm kiếm YouTube"]'),
    ).not.toBeNull();
    const homeLink = container.querySelector<HTMLAnchorElement>(
      'a[href="https://www.youtube.com/"]',
    );
    expect(homeLink).not.toBeNull();
    expect(homeLink?.target).toBe('_blank');
    expect(homeLink?.textContent).toContain('Trang chủ YouTube');
  });

  it('submitting a search lists results and tapping one opens the Player', async () => {
    nativeFetchMock.mockImplementation(async () =>
      new Response(JSON.stringify(SEARCH_FIXTURE), { status: 200 }),
    );
    const onOpenPlayer = vi.fn();
    const container = await renderHome(onOpenPlayer);
    await typeAndSubmit(container, 'Từ khoá tìm kiếm YouTube', 'learn english');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(container.textContent).toContain('Learn English Speaking');
    expect(container.textContent).toContain('English Class');
    expect(container.textContent).toContain('8:38');
    const card = container.querySelector<HTMLButtonElement>(
      '[aria-label="Mở Learn English Speaking"]',
    );
    expect(card).not.toBeNull();
    await act(async () => {
      card?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(loadCaptionsMock).toHaveBeenCalled();
    expect(onOpenPlayer).toHaveBeenCalledWith('abc123XYZ-_', 'watch');
  });

  it('shows an inline error when the search request fails', async () => {
    nativeFetchMock.mockImplementation(async () => {
      throw new Error('offline');
    });
    const container = await renderHome(() => undefined);
    await typeAndSubmit(container, 'Từ khoá tìm kiếm YouTube', 'english');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(container.textContent).toContain('Không tìm được video');
  });
});
