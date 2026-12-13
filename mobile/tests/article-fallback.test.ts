// @vitest-environment happy-dom
/**
 * ArticleScreen original-page-only surface (#220, mobile spec §6.10):
 * the article WebView is the only reading surface — there is no
 * reader-extraction fallback. A native load failure or any native
 * `open` rejection lands on the failed surface with the
 * system-browser button; a script-injection failure or a thin
 * paragraph probe never switches surfaces (the original page stays,
 * tap/selection lookup may simply be limited on that page).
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
const GUARDIAN_URL = 'https://www.theguardian.com/';
const GOOGLE_SEARCH_URL = 'https://www.google.com/search?q=climate';
const FAILED_TEXT = 'Không mở được bài này trong app';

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
}

async function renderArticle(url = ARTICLE_URL): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArticleScreen, {
        storage: fakeStorage(),
        onBack: () => undefined,
        url,
      }),
    );
  });
  return container;
}

async function firePageLoaded(url: string): Promise<void> {
  const onPageLoaded = mocks.handlers.get('pageLoaded');
  expect(onPageLoaded).toBeDefined();
  await act(async () => {
    onPageLoaded?.({ url, title: 'Some title' });
  });
}

async function fireParagraphs(paragraphs: unknown[]): Promise<void> {
  const onParagraphs = mocks.handlers.get('paragraphs');
  expect(onParagraphs).toBeDefined();
  await act(async () => {
    onParagraphs?.({ paragraphs } as never);
  });
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

async function waitForFailed(container: HTMLElement): Promise<boolean> {
  for (let i = 0; i < 80; i += 1) {
    if (container.textContent?.includes(FAILED_TEXT)) return true;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
  return container.textContent?.includes(FAILED_TEXT) ?? false;
}

beforeEach(() => {
  setupMocks();
  // happy-dom reports zero rects; the host must see a measurable
  // frame or it takes the failed surface before `open` runs.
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

describe('ArticleScreen original-page-only surface (#220)', () => {
  it('shows the failed surface with the system-browser button when native open rejects', async () => {
    mocks.open.mockRejectedValue(
      new Error('ArticleBrowser plugin is not implemented'),
    );
    const container = await renderArticle();

    expect(await waitForFailed(container)).toBe(true);
    const button = [...container.querySelectorAll('button')].find((candidate) =>
      candidate.textContent?.includes('Mở bằng trình duyệt hệ thống'),
    );
    expect(button).toBeDefined();
    await act(async () => {
      button?.click();
    });
    expect(mocks.openSystemBrowser).toHaveBeenCalledWith(ARTICLE_URL);
  });

  it('shows the failed surface when the native load fails', async () => {
    const container = await renderArticle();
    const onLoadFailed = mocks.handlers.get('loadFailed');
    expect(onLoadFailed).toBeDefined();

    await act(async () => {
      onLoadFailed?.({ url: ARTICLE_URL, title: '' });
    });

    expect(await waitForFailed(container)).toBe(true);
    expect(container.textContent).toContain(
      'Mở bằng trình duyệt hệ thống để đọc tiếp',
    );
  });

  it('keeps the original page when script injection fails', async () => {
    mocks.evaluate.mockRejectedValue(new Error('evaluate failed'));
    const container = await renderArticle();

    await firePageLoaded(ARTICLE_URL);
    await settle();

    expect(mocks.evaluate).toHaveBeenCalled();
    expect(container.textContent).not.toContain(FAILED_TEXT);
  });

  it('keeps a Guardian-like homepage with <3 paragraphs in the WebView', async () => {
    const container = await renderArticle(GUARDIAN_URL);

    await firePageLoaded(GUARDIAN_URL);
    await fireParagraphs([{ index: 0, text: 'Only one paragraph here.' }]);
    await settle();

    // Tap/selection script + paragraph probe both ran…
    expect(mocks.evaluate).toHaveBeenCalledTimes(2);
    // …and the page simply stays: no failed surface, no demotion.
    expect(container.textContent).not.toContain(FAILED_TEXT);
  });

  it('never switches surface on an empty paragraph probe', async () => {
    const container = await renderArticle();

    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([]);
    await settle();

    expect(container.textContent).not.toContain(FAILED_TEXT);
  });

  it('injects tap/selection only on a Google results page and stays in the WebView', async () => {
    const container = await renderArticle(GOOGLE_SEARCH_URL);

    await firePageLoaded(GOOGLE_SEARCH_URL);
    await fireParagraphs([]);
    await settle();

    expect(mocks.evaluate).toHaveBeenCalledTimes(1);
    const [onlyScript] = mocks.evaluate.mock.calls[0] as [string];
    expect(onlyScript).toContain('__riffechoTapInstalled');
    expect(container.textContent).not.toContain(FAILED_TEXT);
  });
});
