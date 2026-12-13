// @vitest-environment happy-dom
/**
 * ArticleScreen native-failure fallback (#218 review fix, mobile spec
 * §6.10): a native `open` rejection of ANY kind (plugin missing /
 * not implemented / container unavailable — not only the typed
 * unavailable error) and a tap/probe `evaluate` injection failure
 * must both drop to the reader extraction instead of stranding the
 * WebView surface on its loading state. The probe-<3 and
 * loadFailed paths are unchanged and covered by article-inject.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type PageLoadedPayload = { url: string; title: string };

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  evaluate: vi.fn(),
  close: vi.fn(),
  goBack: vi.fn(),
  resize: vi.fn(),
  setVisible: vi.fn(),
  openSystemBrowser: vi.fn(),
  addListener: vi.fn(),
  nativeFetch: vi.fn(),
  handlers: new Map<string, (payload: PageLoadedPayload) => void>(),
}));

vi.mock('@/platform/article-browser', () => {
  class ArticleBrowserUnavailableError extends Error {
    readonly code = 'unavailable' as const;

    constructor() {
      super('ArticleBrowser plugin is not available on this platform');
      this.name = 'ArticleBrowserUnavailableError';
    }
  }
  return {
    ArticleBrowserUnavailableError,
    addArticleBrowserListener: mocks.addListener,
    closeArticleBrowser: mocks.close,
    evaluateArticleScript: mocks.evaluate,
    goBackArticleBrowser: mocks.goBack,
    openArticleBrowser: mocks.open,
    openArticleInSystemBrowser: mocks.openSystemBrowser,
    resizeArticleBrowser: mocks.resize,
    setArticleBrowserVisible: mocks.setVisible,
  };
});
vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
}));
vi.mock('@/screens/LookupSheet', () => ({ LookupSheet: () => null }));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  stopOnDeviceSpeech: vi.fn(),
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn() })),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({
      remove: async () => undefined,
    })),
  },
}));

import { ArticleScreen } from '@/screens/Article';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ARTICLE_URL = 'https://example.com/story';
const READER_MARKER =
  'Reader fallback paragraph carries the article body text.';
const ARTICLE_HTML = `<!doctype html><html><head><title>Fallback Title</title></head><body><article><h1>Fallback Title</h1><p>${READER_MARKER}</p></article></body></html>`;

const roots: Root[] = [];
let rectSpy: ReturnType<typeof vi.spyOn> | undefined;

function fakeStorage() {
  const settings = {
    translationEnabled: false,
    translationSource: 'auto',
    preferAiOverOnDevice: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    aiTtsEnabled: false,
    aiTtsVoice: 'Kore',
    aiTtsModel: '',
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getVideo: vi.fn(async () => null),
    getProgress: vi.fn(async () => null),
    getAiKey: vi.fn(async () => null),
  } as never;
}

function setupMocks(): void {
  mocks.handlers.clear();
  mocks.open.mockReset();
  mocks.open.mockResolvedValue({ canGoBack: false });
  mocks.evaluate.mockReset();
  mocks.evaluate.mockResolvedValue(undefined);
  mocks.close.mockReset();
  mocks.close.mockResolvedValue(undefined);
  mocks.goBack.mockReset();
  mocks.goBack.mockResolvedValue({ canGoBack: false });
  mocks.resize.mockReset();
  mocks.resize.mockResolvedValue(undefined);
  mocks.setVisible.mockReset();
  mocks.setVisible.mockResolvedValue(undefined);
  mocks.openSystemBrowser.mockReset();
  mocks.openSystemBrowser.mockResolvedValue(undefined);
  mocks.addListener.mockReset();
  mocks.addListener.mockImplementation(
    (name: string, listener: (payload: PageLoadedPayload) => void) => {
      mocks.handlers.set(name, listener);
      return Promise.resolve({ remove: async () => undefined });
    },
  );
  mocks.nativeFetch.mockReset();
  mocks.nativeFetch.mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => ARTICLE_HTML,
  });
}

async function renderArticle(): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArticleScreen, {
        storage: fakeStorage(),
        onBack: () => undefined,
        url: ARTICLE_URL,
      }),
    );
  });
  return container;
}

async function waitForText(
  container: HTMLElement,
  text: string,
): Promise<boolean> {
  for (let i = 0; i < 80; i += 1) {
    if (container.textContent?.includes(text)) return true;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  return container.textContent?.includes(text) ?? false;
}

beforeEach(() => {
  setupMocks();
  // happy-dom reports zero rects; the host must see a measurable
  // frame or it takes the frame-null fallback before `open` runs.
  rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
  rectSpy.mockReturnValue({
    x: 0,
    y: 100,
    width: 390,
    height: 600,
    top: 100,
    left: 0,
    bottom: 700,
    right: 390,
    toJSON: () => '',
  } as DOMRect);
});

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  rectSpy?.mockRestore();
  rectSpy = undefined;
});

describe('ArticleScreen native failure fallback', () => {
  it('falls back to reader when native open rejects with a generic error', async () => {
    mocks.open.mockRejectedValue(
      new Error('ArticleBrowser plugin is not implemented'),
    );
    const container = await renderArticle();

    expect(await waitForText(container, READER_MARKER)).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalled();
  });

  it('falls back to reader when tap-script injection rejects', async () => {
    mocks.evaluate.mockRejectedValue(new Error('evaluate failed'));
    const container = await renderArticle();
    const onPageLoaded = mocks.handlers.get('pageLoaded');
    expect(onPageLoaded).toBeDefined();

    await act(async () => {
      onPageLoaded?.({ url: ARTICLE_URL, title: 'Some title' });
    });

    expect(await waitForText(container, READER_MARKER)).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalled();
  });

  it('falls back to reader when probe-script injection rejects', async () => {
    mocks.evaluate.mockReset();
    mocks.evaluate.mockResolvedValueOnce(undefined);
    mocks.evaluate.mockRejectedValueOnce(new Error('probe failed'));
    const container = await renderArticle();
    const onPageLoaded = mocks.handlers.get('pageLoaded');
    expect(onPageLoaded).toBeDefined();

    await act(async () => {
      onPageLoaded?.({ url: ARTICLE_URL, title: 'Some title' });
    });

    expect(await waitForText(container, READER_MARKER)).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalled();
  });
});
