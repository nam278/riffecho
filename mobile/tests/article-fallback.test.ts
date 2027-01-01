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
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  nativeFetch: vi.fn(),
  open: vi.fn(),
  evaluate: vi.fn(),
  close: vi.fn(),
  goBack: vi.fn(),
  resize: vi.fn(),
  setVisible: vi.fn(),
  captureSnapshot: vi.fn(),
  openSystemBrowser: vi.fn(),
  addListener: vi.fn(),
  speakOnDeviceWithId: vi.fn(),
  stopOnDeviceSpeech: vi.fn(),
  addOnDeviceSpeechEndListener: vi.fn(),
  speechEndUnsubscribe: vi.fn(),
  handlers: new Map<string, (payload: unknown) => void>(),
  lookupSheetProps: null as {
    onClose: () => void;
    initialText: string;
    onBtwCommand?: ((question: string) => void) | null;
  } | null,
}));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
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
    captureArticleSnapshot: mocks.captureSnapshot,
    closeArticleBrowser: mocks.close,
    evaluateArticleScript: mocks.evaluate,
    goBackArticleBrowser: mocks.goBack,
    openArticleBrowser: mocks.open,
    openArticleInSystemBrowser: mocks.openSystemBrowser,
    resizeArticleBrowser: mocks.resize,
    setArticleBrowserVisible: mocks.setVisible,
  };
});
vi.mock('@/screens/LookupSheet', () => ({
  LookupSheet: (props: {
    onClose: () => void;
    initialText: string;
    onBtwCommand?: ((question: string) => void) | null;
  }) => {
    mocks.lookupSheetProps = props;
    return null;
  },
}));
vi.mock('@/platform/speech-synthesis', () => ({
  speakOnDevice: vi.fn(async () => undefined),
  speakOnDeviceWithId: mocks.speakOnDeviceWithId,
  stopOnDeviceSpeech: mocks.stopOnDeviceSpeech,
  addOnDeviceSpeechEndListener: mocks.addOnDeviceSpeechEndListener,
}));
vi.mock('@/platform/tts-playback', () => ({
  unlockAudioContext: vi.fn(() => null),
  playBase64Audio: vi.fn(async () => ({ stop: vi.fn(), onended: null })),
}));
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: vi.fn(async () => ({
      remove: async () => undefined,
    })),
  },
}));

import { ArticleScreen } from '@/screens/Article';
import { resetAiCatalogCache } from '@/state/ai-config';
import { clearSentenceExplanationCache } from '@/state/article-explain';
import {
  loadReadingHistory,
  type ReadingHistoryStore,
} from '@/state/reader-history';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ARTICLE_URL = 'https://example.com/story';
const GUARDIAN_URL = 'https://www.theguardian.com/';
const GOOGLE_SEARCH_URL = 'https://www.google.com/search?q=climate';
const FAILED_TEXT = 'Không mở được bài này trong app';
const SNAPSHOT_DATA_URL = 'data:image/jpeg;base64,FAKEJPEG';

const roots: Root[] = [];
let rectSpy: ReturnType<typeof vi.spyOn> | undefined;

function fakeStorage(
  overrides: {
    settings?: Record<string, unknown>;
    aiKey?: string | null;
  } = {},
) {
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
    ...overrides.settings,
  };
  return {
    getIndex: vi.fn(async () => ({ videoIds: [], settings })),
    getVideo: vi.fn(async () => null),
    getProgress: vi.fn(async () => null),
    getAiKey: vi.fn(async () => overrides.aiKey ?? null),
  } as never;
}

function setupMocks(): void {
  resetAiCatalogCache();
  clearSentenceExplanationCache();
  mocks.nativeFetch.mockReset();
  mocks.nativeFetch.mockImplementation(async () =>
    new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Bản dịch đoạn một.' } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
  );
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
  mocks.captureSnapshot.mockReset();
  mocks.captureSnapshot.mockResolvedValue(SNAPSHOT_DATA_URL);
  mocks.lookupSheetProps = null;
  mocks.speakOnDeviceWithId.mockReset();
  mocks.speakOnDeviceWithId.mockResolvedValue('utt-1');
  mocks.stopOnDeviceSpeech.mockReset();
  mocks.stopOnDeviceSpeech.mockImplementation(() => undefined);
  mocks.speechEndUnsubscribe.mockReset();
  mocks.speechEndUnsubscribe.mockImplementation(() => undefined);
  mocks.addOnDeviceSpeechEndListener.mockReset();
  mocks.addOnDeviceSpeechEndListener.mockImplementation(
    () => mocks.speechEndUnsubscribe,
  );
  mocks.openSystemBrowser.mockReset();
  mocks.openSystemBrowser.mockResolvedValue(undefined);
  mocks.addListener.mockReset();
  mocks.addListener.mockImplementation(
    (name: string, listener: (payload: unknown) => void) => {
      mocks.handlers.set(name, listener);
      return Promise.resolve({ remove: async () => undefined });
    },
  );
}

async function renderArticle(
  url = ARTICLE_URL,
  storage?: ReturnType<typeof fakeStorage>,
  historyArea?: ReadingHistoryStore,
  extra: {
    focus?: boolean;
    focusRevealed?: boolean;
    onFocusChange?: (focus: boolean) => void;
    onRevealFocus?: () => void;
  } = {},
): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArticleScreen, {
        historyArea,
        storage: storage ?? fakeStorage(),
        onBack: () => undefined,
        url,
        ...extra,
      }),
    );
  });
  return container;
}

function fakeHistoryStore(): ReadingHistoryStore {
  const data = new Map<string, unknown>();
  return {
    get: async (keys) => {
      if (keys === undefined || keys === null) return Object.fromEntries(data);
      const wanted = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of wanted) if (data.has(key)) out[key] = data.get(key);
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
    },
  };
}

async function firePageLoaded(url: string, title = 'Some title'): Promise<void> {
  const onPageLoaded = mocks.handlers.get('pageLoaded');
  expect(onPageLoaded).toBeDefined();
  await act(async () => {
    onPageLoaded?.({ url, title });
  });
}

async function fireParagraphs(paragraphs: unknown[]): Promise<void> {
  const onParagraphs = mocks.handlers.get('paragraphs');
  expect(onParagraphs).toBeDefined();
  await act(async () => {
    onParagraphs?.({ paragraphs } as never);
  });
}

async function firePageBackground(color: string): Promise<void> {
  const onPageBackground = mocks.handlers.get('pageBackground');
  expect(onPageBackground).toBeDefined();
  await act(async () => {
    onPageBackground?.({ color } as never);
  });
}

async function fireParagraphAction(payload: {
  action: string;
  index: number;
  text: string;
}): Promise<void> {
  const onParagraphAction = mocks.handlers.get('paragraphAction') as unknown as
    | ((payload: { action: string; index: number; text: string }) => void)
    | undefined;
  expect(onParagraphAction).toBeDefined();
  await act(async () => {
    onParagraphAction?.(payload);
  });
}

function evaluatedScripts(): string[] {
  return mocks.evaluate.mock.calls.map((call: unknown[]) => String(call[0]));
}

async function waitForEvaluateContaining(text: string): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    if (evaluatedScripts().some((script) => script.includes(text))) return true;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return evaluatedScripts().some((script) => script.includes(text));
}

async function fireWordTap(word: string): Promise<void> {
  const onWordTap = mocks.handlers.get('wordTap') as unknown as
    | ((payload: { word: string }) => void)
    | undefined;
  expect(onWordTap).toBeDefined();
  await act(async () => {
    onWordTap?.({ word });
  });
}

async function fireUrlChanged(url: string): Promise<void> {
  const onUrlChanged = mocks.handlers.get('urlChanged');
  expect(onUrlChanged).toBeDefined();
  await act(async () => {
    onUrlChanged?.({ url, title: 'Some title' });
  });
}

function snapshotImg(container: HTMLElement): HTMLImageElement | null {
  return container.querySelector<HTMLImageElement>(
    'img[data-article-snapshot]',
  );
}

async function waitForHide(): Promise<boolean> {
  // Window must exceed the host snapshot budget (2.1s) so the
  // hanging-capture test observes the hide when the budget expires.
  for (let i = 0; i < 400; i += 1) {
    if (
      mocks.setVisible.mock.calls.some(
        (call: unknown[]) => call[0] === false,
      )
    ) {
      return true;
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return mocks.setVisible.mock.calls.some(
    (call: unknown[]) => call[0] === false,
  );
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
}

async function waitForContainerText(
  container: HTMLElement,
  text: string,
): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    if (container.textContent?.includes(text)) return true;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return container.textContent?.includes(text) ?? false;
}

function buttonByText(container: HTMLElement, text: string): HTMLButtonElement | undefined {
  return [...container.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.textContent?.trim() === text,
  );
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

    // Tap/selection script + paragraph probe + Dịch actions +
    // cosmetic ad-hide sheet (#227) ran…
    expect(mocks.evaluate).toHaveBeenCalledTimes(4);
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

  it('captures the snapshot before hiding, shows it while the sheet is open, and drops it after close+reshow', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    await settle();

    // Capture ran, and it ran BEFORE the hide call.
    expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
    const captureOrder = mocks.captureSnapshot.mock.invocationCallOrder[0];
    const hideOrder = mocks.setVisible.mock.invocationCallOrder.find(
      (order: number, index: number) =>
        (mocks.setVisible.mock.calls[index] as unknown[])[0] === false &&
        order > 0,
    );
    expect(hideOrder).toBeDefined();
    expect(captureOrder).toBeLessThan(hideOrder as number);
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);

    // Sheet opened with the tapped word; snapshot img sits behind it.
    expect(mocks.lookupSheetProps?.initialText).toBe('climate');
    expect(snapshotImg(container)?.getAttribute('src')).toBe(
      SNAPSHOT_DATA_URL,
    );

    await act(async () => {
      mocks.lookupSheetProps?.onClose();
    });
    await settle();

    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(snapshotImg(container)).toBeNull();
  });

  it('opens the sheet without waiting for the hide bridge round-trip', async () => {
    // Hide invocation hangs (slow bridge response): the sheet must
    // still open as soon as the hide is dispatched, or the tap feels
    // dead until the native round-trip settles.
    mocks.setVisible.mockImplementation((visible: boolean) =>
      visible
        ? Promise.resolve(undefined)
        : new Promise<void>(() => undefined),
    );
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    await settle();

    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
    expect(mocks.lookupSheetProps?.initialText).toBe('climate');
    expect(snapshotImg(container)?.getAttribute('src')).toBe(
      SNAPSHOT_DATA_URL,
    );
  });

  it('decodes the snapshot before hiding, so no blank gap flashes behind the sheet', async () => {
    // Controlled Image.decode: while the backdrop JPEG is still
    // decoding, the native view must stay up (no hide dispatched,
    // no sheet yet); once decoded, hide + sheet proceed together.
    const OriginalImage = globalThis.Image;
    let resolveDecode: () => void = () => undefined;
    const decodeGate = new Promise<void>((resolve) => {
      resolveDecode = resolve;
    });
    class ControlledImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      src = '';
      decode(): Promise<void> {
        return decodeGate;
      }
    }
    (globalThis as { Image: unknown }).Image = ControlledImage;
    try {
      const container = await renderArticle();
      await firePageLoaded(ARTICLE_URL);
      await settle();

      await fireWordTap('climate');
      await settle();

      expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
      expect(mocks.setVisible).not.toHaveBeenCalledWith(false);
      expect(mocks.lookupSheetProps).toBeNull();

      resolveDecode();
      await settle();

      expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
      expect(mocks.lookupSheetProps?.initialText).toBe('climate');
      expect(snapshotImg(container)?.getAttribute('src')).toBe(
        SNAPSHOT_DATA_URL,
      );
    } finally {
      (globalThis as { Image: unknown }).Image = OriginalImage;
    }
  });

  it('still hides and opens the sheet when snapshot capture fails, with no img and no crash', async () => {
    mocks.captureSnapshot.mockRejectedValue(new Error('snapshot exploded'));
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    await settle();

    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
    expect(mocks.lookupSheetProps?.initialText).toBe('climate');
    expect(snapshotImg(container)).toBeNull();
    expect(container.textContent).not.toContain(FAILED_TEXT);
  });

  it('still hides when snapshot capture hangs (timeout guard never blocks hiding)', async () => {
    mocks.captureSnapshot.mockImplementation(
      () => new Promise<string | null>(() => undefined),
    );
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');

    expect(await waitForHide()).toBe(true);
    await settle();
    expect(mocks.lookupSheetProps?.initialText).toBe('climate');
    expect(snapshotImg(container)).toBeNull();
  });

  it('drops a pending capture when loadFailed lands during it: no snapshot, no sheet, no late hide', async () => {
    let resolveCapture: (value: string | null) => void = () => undefined;
    mocks.captureSnapshot.mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          resolveCapture = resolve;
        }),
    );
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    // Capture is in flight; nothing hidden or opened yet.
    expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.setVisible).not.toHaveBeenCalledWith(false);

    const onLoadFailed = mocks.handlers.get('loadFailed');
    expect(onLoadFailed).toBeDefined();
    await act(async () => {
      onLoadFailed?.({ url: ARTICLE_URL, title: '' });
    });

    await act(async () => {
      resolveCapture(SNAPSHOT_DATA_URL);
    });
    await settle();

    expect(container.textContent).toContain(FAILED_TEXT);
    expect(snapshotImg(container)).toBeNull();
    expect(mocks.lookupSheetProps).toBeNull();
    expect(mocks.setVisible).not.toHaveBeenCalledWith(false);
  });

  it('drops a pending capture when urlChanged lands during it: no snapshot, no sheet, no late hide', async () => {
    let resolveCapture: (value: string | null) => void = () => undefined;
    mocks.captureSnapshot.mockImplementation(
      () =>
        new Promise<string | null>((resolve) => {
          resolveCapture = resolve;
        }),
    );
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.setVisible).not.toHaveBeenCalledWith(false);

    await fireUrlChanged('https://example.com/other');

    await act(async () => {
      resolveCapture(SNAPSHOT_DATA_URL);
    });
    await settle();

    expect(container.textContent).not.toContain(FAILED_TEXT);
    expect(snapshotImg(container)).toBeNull();
    expect(mocks.lookupSheetProps).toBeNull();
    expect(mocks.setVisible).not.toHaveBeenCalledWith(false);
  });

  it('clears the snapshot on navigation (urlChanged) while the sheet is open', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    await fireWordTap('climate');
    await settle();
    expect(snapshotImg(container)).not.toBeNull();

    await fireUrlChanged('https://example.com/other');
    await settle();

    expect(snapshotImg(container)).toBeNull();
  });

  it('clears the snapshot on pageLoaded and on the failed surface', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    await fireWordTap('climate');
    await settle();
    expect(snapshotImg(container)).not.toBeNull();

    await firePageLoaded('https://example.com/next');
    await settle();
    expect(snapshotImg(container)).toBeNull();

    // Re-open (fresh snapshot), then a load failure lands on the
    // failed surface with no snapshot left behind.
    await fireWordTap('storm');
    await settle();
    expect(snapshotImg(container)).not.toBeNull();

    const onLoadFailed = mocks.handlers.get('loadFailed');
    expect(onLoadFailed).toBeDefined();
    await act(async () => {
      onLoadFailed?.({ url: ARTICLE_URL, title: '' });
    });
    await settle();

    expect(await waitForFailed(container)).toBe(true);
    expect(snapshotImg(container)).toBeNull();
  });

  it('shows a clear reason at the paragraph when translation is insufficient, with no network call (#221)', async () => {
    await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);
    mocks.evaluate.mockClear();

    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });

    expect(await waitForEvaluateContaining('Chưa bật dịch')).toBe(true);
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(mocks.lookupSheetProps).toBeNull();
  });

  it('caches a paragraph translation for the document session and clears it on the next load (#221)', async () => {
    await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { translationEnabled: true, translationSource: 'ai' },
        aiKey: 'test-key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);

    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });
    expect(await waitForEvaluateContaining('Bản dịch đoạn một.')).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);

    // Re-tap in the same document: served from the session cache.
    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);

    // A new document load discards the cache: translating calls again.
    await firePageLoaded('https://example.com/next');
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);
    mocks.evaluate.mockClear();
    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });
    expect(await waitForEvaluateContaining('Bản dịch đoạn một.')).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(2);
  });

  it('does not leave a paragraph stuck translating after the epoch moves on (#221)', async () => {
    await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { translationEnabled: true, translationSource: 'ai' },
        aiKey: 'test-key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);

    // The first translate stays in flight forever (epoch-dropped when
    // it eventually settles); the second fetch answers normally.
    let fetchCalls = 0;
    mocks.nativeFetch.mockImplementation(async () => {
      fetchCalls += 1;
      if (fetchCalls === 1) {
        return new Promise<Response>(() => undefined);
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Bản dịch đoạn một.' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    });
    mocks.evaluate.mockClear();

    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });
    // Wait until the first translate is actually in flight.
    for (let i = 0; i < 200 && mocks.nativeFetch.mock.calls.length < 1; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);

    // Navigation bumps the epoch: the in-flight result will be
    // dropped, so its index must not stay marked translating.
    await fireUrlChanged('https://example.com/next');
    await fireParagraphAction({
      action: 'translate',
      index: 0,
      text: 'Climate talks resume today.',
    });

    expect(await waitForEvaluateContaining('Bản dịch đoạn một.')).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(2);
  });

  it('injects the Dịch actions script on article pages but not on Google results (#221)', async () => {
    await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    const articleScripts = evaluatedScripts().join('\n');
    expect(articleScripts).toContain('__riffechoShowParagraphTranslation');
    expect(articleScripts).toContain('riffecho-dich-btn');
    // AI is not configured here: the per-paragraph explain chip stays
    // out of the injected script (#236 reader surface).
    expect(articleScripts).toContain('var EXPLAIN_ENABLED = false');
    // Cosmetic ad-hide sheet rides along on article pages (#227)…
    expect(articleScripts).toContain('riffecho-cosmetic-ad-style');
    expect(articleScripts).toContain('adsbygoogle');
  });

  it('injects the per-paragraph explain chip only when AI is configured (#236 reader surface)', async () => {
    await renderArticle(ARTICLE_URL, fakeStorage({ aiKey: 'test-key' }));
    await firePageLoaded(ARTICLE_URL);

    expect(
      await waitForEvaluateContaining('var EXPLAIN_ENABLED = true'),
    ).toBe(true);
  });

  it('opens the paragraph explain offer with no lookup action and no network until confirm (#236 reader surface)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    const paragraph = 'The day immediately before today';
    await fireParagraphs([{ index: 0, text: paragraph }]);

    await fireParagraphAction({
      action: 'explain',
      index: 0,
      text: paragraph,
    });
    await settle();

    // The offer is the whole paragraph, and the secondary lookup
    // action is hidden: a multi-word lookup of a whole paragraph is
    // a dead end.
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
    expect(buttonByText(container, 'Tra từ cụm này')).toBeUndefined();
    expect(container.textContent).toContain(paragraph);
    expect(mocks.lookupSheetProps).toBeNull();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
  });

  it('ignores the paragraph explain action when AI is no longer configured (#236 reader surface)', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([
      { index: 0, text: 'The day immediately before today' },
    ]);
    mocks.evaluate.mockClear();

    await fireParagraphAction({
      action: 'explain',
      index: 0,
      text: 'The day immediately before today',
    });
    await settle();

    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(mocks.lookupSheetProps).toBeNull();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(mocks.setVisible).not.toHaveBeenCalled();
  });

  it('clears stale paragraphs at the start of the pageLoaded handler (source pin until #221 consumes paragraphsRef)', () => {
    // paragraphsRef has no rendered consumer yet (#221 will read it),
    // so the lightest honest assertion is a source pin: the clear
    // must run before the injection/probe for the new page, so a
    // failed probe cannot leave the previous page's paragraphs.
    // happy-dom rewrites import.meta.url away from file:, so probe
    // the two plausible cwds (mobile/ via --prefix, repo root).
    const candidates = [
      join(process.cwd(), 'src', 'screens', 'Article.tsx'),
      join(process.cwd(), 'mobile', 'src', 'screens', 'Article.tsx'),
    ];
    const articlePath =
      candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
    const source = readFileSync(articlePath, 'utf8');
    const handlerStart = source.indexOf(
      "addArticleBrowserListener('pageLoaded'",
    );
    const clearIndex = source.indexOf(
      'paragraphsRef.current = []',
      handlerStart,
    );
    const injectIndex = source.indexOf(
      'void injectScripts(effectiveUrl)',
      handlerStart,
    );
    expect(handlerStart).toBeGreaterThan(-1);
    expect(clearIndex).toBeGreaterThan(handlerStart);
    expect(injectIndex).toBeGreaterThan(handlerStart);
    expect(clearIndex).toBeLessThan(injectIndex);
  });

  it('does not let a stale translate finally clear the new page in-flight guard (#227 drive-by)', async () => {
    await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { translationEnabled: true, translationSource: 'ai' },
        aiKey: 'test-key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);

    const pending: Array<{ resolve: (response: Response) => void }> = [];
    mocks.nativeFetch.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          pending.push({ resolve });
        }),
    );
    const aiResponse = () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Bản dịch đoạn một.' } }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    const tap = () =>
      fireParagraphAction({
        action: 'translate',
        index: 0,
        text: 'Climate talks resume today.',
      });
    async function waitForPending(count: number): Promise<void> {
      for (let i = 0; i < 200 && pending.length < count; i += 1) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
        });
      }
      expect(pending.length).toBeGreaterThanOrEqual(count);
    }

    mocks.evaluate.mockClear();
    await tap();
    await waitForPending(1);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);

    // Navigation bumps the epoch and clears the guard; the new
    // page starts its own translate for the same index.
    await fireUrlChanged('https://example.com/next');
    await tap();
    await waitForPending(2);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(2);

    // The stale translate settles now and is epoch-dropped. Its
    // finally must NOT delete the new page's in-flight guard.
    await act(async () => {
      pending[0]?.resolve(aiResponse());
    });
    await settle();

    // A third tap while fetch #2 is still in flight stays blocked.
    await tap();
    await settle();
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(2);

    await act(async () => {
      pending[1]?.resolve(aiResponse());
    });
    expect(await waitForEvaluateContaining('Bản dịch đoạn một.')).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(2);
  });

  it('offers explanation for a sentence-like selection when AI is configured, then calls once on tap (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      // Translation stays disabled in these settings on purpose: the
      // explain gate is the AI-configured probe only (§6.10).
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    let resolveFetch: ((response: Response) => void) | undefined;
    mocks.nativeFetch.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();

    // Offer sheet only: no lookup opened, no network yet, and the
    // page snapshot is painted behind the hidden WebView exactly
    // like the lookup sheet (#220 helpers).
    expect(mocks.lookupSheetProps).toBeNull();
    expect(snapshotImg(container)?.getAttribute('src')).toBe(
      SNAPSHOT_DATA_URL,
    );
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(container.textContent).toContain(sentence);
    const explainButton = buttonByText(container, 'Giải thích câu này');
    expect(explainButton).toBeDefined();

    await act(async () => {
      explainButton?.click();
    });
    expect(await waitForContainerText(container, 'Đang giải thích')).toBe(
      true,
    );
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
    const [, init] = mocks.nativeFetch.mock.calls[0] as [
      string,
      RequestInit | undefined,
    ];
    expect(String(init?.body)).toContain(sentence);

    await act(async () => {
      resolveFetch?.(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.',
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    });
    expect(
      await waitForContainerText(container, 'Nghĩa: đàm phán khí hậu'),
    ).toBe(true);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);

    // Closing returns to the live page (scroll-intact WebView).
    // The sheet plays its 150ms exit animation before unmounting.
    const closeButton = buttonByText(container, 'Đóng');
    expect(closeButton).toBeDefined();
    await act(async () => {
      closeButton?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(snapshotImg(container)).toBeNull();
  });

  it('keeps the #220 lookup path for a sentence-like selection when AI is not configured (#222)', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();

    expect(mocks.lookupSheetProps?.initialText).toBe(sentence);
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('keeps single-word taps on the #220 lookup path even when AI is configured (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('climate');
    await settle();

    expect(mocks.lookupSheetProps?.initialText).toBe('climate');
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('keeps a single punctuated word on the lookup path when AI is configured (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    await fireWordTap('Thanks.');
    await settle();

    expect(mocks.lookupSheetProps?.initialText).toBe('Thanks.');
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('shows the existing AI failure copy in the sheet when the provider errors (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();
    mocks.nativeFetch.mockImplementation(async () =>
      new Response('provider boom', { status: 500 }),
    );

    await fireWordTap('Climate talks resume today in the capital.');
    await settle();
    const explainButton = buttonByText(container, 'Giải thích câu này');
    expect(explainButton).toBeDefined();

    await act(async () => {
      explainButton?.click();
    });
    expect(await waitForContainerText(container, 'đang lỗi')).toBe(true);
    expect(mocks.lookupSheetProps).toBeNull();
  });

  it('switches from the offer to LookupSheet when "Tra từ cụm này" is tapped (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
    expect(mocks.lookupSheetProps).toBeNull();

    // The WebView is already hidden behind the snapshot: switching
    // sheets must not round-trip it visible in between.
    mocks.setVisible.mockClear();
    const lookupButton = buttonByText(container, 'Tra từ cụm này');
    expect(lookupButton).toBeDefined();
    await act(async () => {
      lookupButton?.click();
    });
    await settle();

    expect(mocks.lookupSheetProps?.initialText).toBe(sentence);
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(buttonByText(container, 'Tra từ cụm này')).toBeUndefined();
    expect(mocks.setVisible).not.toHaveBeenCalledWith(true);
    expect(snapshotImg(container)?.getAttribute('src')).toBe(
      SNAPSHOT_DATA_URL,
    );
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('re-shows the WebView when navigation closes the explain offer (#222, S1)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);

    // urlChanged path: the sheet closes for the old document, so the
    // native WebView must become visible again instead of staying
    // INVISIBLE behind no sheet at all.
    mocks.setVisible.mockClear();
    await fireUrlChanged('https://example.com/other');
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(snapshotImg(container)).toBeNull();
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();

    // Re-open the offer on the new page, then the pageLoaded path.
    await fireWordTap(sentence);
    await settle();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();

    mocks.setVisible.mockClear();
    await firePageLoaded('https://example.com/next');
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(snapshotImg(container)).toBeNull();
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
  });

  it('aborts the in-flight explanation when the sheet closes during loading and drops the late answer (#222)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    let resolveFetch: ((response: Response) => void) | undefined;
    let fetchSignal: AbortSignal | undefined;
    mocks.nativeFetch.mockImplementation(
      (_url: string, init?: RequestInit) => {
        fetchSignal = init?.signal ?? undefined;
        return new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        });
      },
    );

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();
    const explainButton = buttonByText(container, 'Giải thích câu này');
    expect(explainButton).toBeDefined();

    await act(async () => {
      explainButton?.click();
    });
    expect(await waitForContainerText(container, 'Đang giải thích')).toBe(
      true,
    );
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
    expect(fetchSignal).toBeDefined();

    // Close mid-flight: unmount aborts the request and re-shows the
    // live page; the late completion must never paint an answer.
    const closeButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Đóng"]',
    );
    expect(closeButton).not.toBeNull();
    await act(async () => {
      closeButton?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    await settle();

    expect(fetchSignal?.aborted).toBe(true);
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(container.textContent).not.toContain('Đang giải thích');
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();

    const lateAnswer = 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay ở thủ đô.';
    await act(async () => {
      resolveFetch?.(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: lateAnswer } }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    });
    await settle();

    expect(container.textContent).not.toContain(lateAnswer);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
  });

  it('drops a sentence-like pick while the explain offer is open instead of opening LookupSheet too (#222, S3)', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ aiKey: 'test-key' }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
    expect(mocks.lookupSheetProps).toBeNull();

    // A second sentence-like pick landing while the offer is open
    // must not fall through to the lookup sheet (double sheets).
    const otherSentence = 'The minister announced a new plan today.';
    await fireWordTap(otherSentence);
    await settle();

    expect(mocks.lookupSheetProps).toBeNull();
    expect(buttonByText(container, 'Giải thích câu này')).toBeDefined();
    expect(container.textContent).toContain(sentence);
    expect(container.textContent).not.toContain(otherSentence);
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('routes a sentence-like selection straight to lookup on a Google results page, with no AI probe (#222 Google exemption)', async () => {
    const storage = fakeStorage({ aiKey: 'test-key' });
    const getAiKeyMock = (
      storage as unknown as { getAiKey: ReturnType<typeof vi.fn> }
    ).getAiKey;
    const container = await renderArticle(GOOGLE_SEARCH_URL, storage);
    await firePageLoaded(GOOGLE_SEARCH_URL);
    await settle();
    // Start counting probe key reads from here: settings load above
    // must not be charged to (or credited against) the pick below.
    getAiKeyMock.mockClear();

    const sentence = 'Climate talks resume today in the capital.';
    await fireWordTap(sentence);
    await settle();

    // Google results (§6.10 middle): tap/selection lookup only —
    // the sentence opens LookupSheet directly, no explain offer,
    // and the no-network AI probe never runs (no key read, no fetch).
    expect(mocks.lookupSheetProps?.initialText).toBe(sentence);
    expect(buttonByText(container, 'Giải thích câu này')).toBeUndefined();
    expect(getAiKeyMock).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('speaks a paragraph with the device voice when AI TTS is off (zero network), and stops on re-tap (#223)', async () => {
    await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);
    mocks.evaluate.mockClear();

    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();

    // AI TTS off in the default settings: no TTS network call, the
    // on-device voice reads the exact captured paragraph, and the
    // chip state is pushed into the page.
    expect(mocks.speakOnDeviceWithId).toHaveBeenCalledWith(
      'Climate talks resume today.',
    );
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
    expect(await waitForEvaluateContaining('__riffechoShowParagraphSpeaking')).toBe(true);

    // Tap again: stop, no second utterance.
    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();
    expect(mocks.stopOnDeviceSpeech).toHaveBeenCalledTimes(1);
    expect(mocks.speakOnDeviceWithId).toHaveBeenCalledTimes(1);
  });

  it('stops paragraph speech on navigation (urlChanged epoch bump) (#223)', async () => {
    await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);

    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();
    expect(mocks.speakOnDeviceWithId).toHaveBeenCalledTimes(1);
    expect(mocks.stopOnDeviceSpeech).not.toHaveBeenCalled();

    await fireUrlChanged('https://example.com/next');
    await settle();
    expect(mocks.stopOnDeviceSpeech).toHaveBeenCalledTimes(1);
  });

  it('drops a speak tap that arrives while the lookup sheet is open (#223)', async () => {
    await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    await fireWordTap('climate');
    await settle();
    expect(mocks.lookupSheetProps?.initialText).toBe('climate');

    mocks.speakOnDeviceWithId.mockClear();
    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();

    // WebView hidden behind the sheet: the tap is dropped, nothing
    // sounds and no TTS request is made.
    expect(mocks.speakOnDeviceWithId).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('falls back to the device voice when AI TTS is on but the request fails (#223)', async () => {
    await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { aiTtsEnabled: true },
        aiKey: 'test-key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await fireParagraphs([{ index: 0, text: 'Climate talks resume today.' }]);
    mocks.nativeFetch.mockImplementation(async () => {
      throw new Error('network down');
    });

    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: 'Climate talks resume today.',
    });
    await settle();

    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
    expect(mocks.speakOnDeviceWithId).toHaveBeenCalledWith(
      'Climate talks resume today.',
    );
  });

  it('passes the 1000-char paragraph cap to the shared TTS seam so AI reads a >500-char paragraph in full (#223)', async () => {
    await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { aiTtsEnabled: true },
        aiKey: 'test-key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    const longParagraph = `${'word '.repeat(168)}end`;
    expect(longParagraph).toHaveLength(843);
    await fireParagraphs([{ index: 0, text: longParagraph }]);
    let requestBody: string | undefined;
    mocks.nativeFetch.mockImplementation(
      async (_url: string, init?: RequestInit) => {
        requestBody = init?.body as string;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        data: 'AAECAwQ=',
                        mimeType: 'audio/wav',
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    );

    await fireParagraphAction({
      action: 'speak',
      index: 0,
      text: longParagraph,
    });
    await settle();

    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(requestBody ?? '{}') as {
      contents: Array<{ parts: Array<{ text: string }> }>;
    };
    const sentText = payload.contents[0]?.parts[0]?.text ?? '';
    expect(sentText).toBe(longParagraph);
    expect(sentText).toHaveLength(843);
  });
});

describe('ArticleScreen reading-history recording (#224)', () => {
  async function waitForHistory(
    store: ReadingHistoryStore,
    predicate: (entries: ReturnType<typeof loadReadingHistory> extends Promise<infer T> ? T : never) => boolean,
  ): Promise<boolean> {
    for (let i = 0; i < 100; i += 1) {
      const entries = await loadReadingHistory(store);
      if (predicate(entries)) return true;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    return predicate(await loadReadingHistory(store));
  }

  it('records an article on successful pageLoaded with the payload title', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(ARTICLE_URL, undefined, historyArea);
    const before = Date.now();

    await firePageLoaded(ARTICLE_URL, 'Climate story');

    expect(
      await waitForHistory(historyArea, (entries) => entries.length === 1),
    ).toBe(true);
    const entries = await loadReadingHistory(historyArea);
    expect(entries[0]?.title).toBe('Climate story');
    expect(entries[0]?.url).toBe(ARTICLE_URL);
    expect(entries[0]?.source).toBe('example.com');
    expect(entries[0]?.openedAt).toBeGreaterThanOrEqual(before);
    expect(entries[0]?.openedAt).toBeLessThanOrEqual(Date.now());
  });

  it('falls back to the hostname when the loaded title is empty', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(ARTICLE_URL, undefined, historyArea);

    await firePageLoaded(ARTICLE_URL, '');

    expect(
      await waitForHistory(historyArea, (entries) => entries.length === 1),
    ).toBe(true);
    expect((await loadReadingHistory(historyArea))[0]?.title).toBe('example.com');
  });

  it('does not record a Google search-results page', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(GOOGLE_SEARCH_URL, undefined, historyArea);

    await firePageLoaded(GOOGLE_SEARCH_URL);
    await settle();

    expect(await loadReadingHistory(historyArea)).toEqual([]);
  });

  it('does not record an exact preset homepage', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(GUARDIAN_URL, undefined, historyArea);

    await firePageLoaded(GUARDIAN_URL);
    await settle();

    expect(await loadReadingHistory(historyArea)).toEqual([]);
  });

  it('records the article tapped through from Google results, once', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(GOOGLE_SEARCH_URL, undefined, historyArea);

    await firePageLoaded(GOOGLE_SEARCH_URL);
    await firePageLoaded(ARTICLE_URL, 'Tapped-through story');

    expect(
      await waitForHistory(historyArea, (entries) => entries.length === 1),
    ).toBe(true);
    await settle();
    const entries = await loadReadingHistory(historyArea);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.url).toBe(ARTICLE_URL);
    expect(entries[0]?.title).toBe('Tapped-through story');
  });

  it('reopening an article moves it to the front without duplicating', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(ARTICLE_URL, undefined, historyArea);
    const otherUrl = 'https://example.org/other-story';

    await firePageLoaded(ARTICLE_URL, 'First story');
    await firePageLoaded(otherUrl, 'Other story');
    await firePageLoaded(ARTICLE_URL, 'First story again');

    expect(
      await waitForHistory(
        historyArea,
        (entries) =>
          entries.length === 2 && entries[0]?.title === 'First story again',
      ),
    ).toBe(true);
    const entries = await loadReadingHistory(historyArea);
    expect(entries.map((item) => item.url)).toEqual([ARTICLE_URL, otherUrl]);
  });

  it('does not record on urlChanged alone (pageLoaded is the success signal)', async () => {
    const historyArea = fakeHistoryStore();
    await renderArticle(ARTICLE_URL, undefined, historyArea);

    await fireUrlChanged(ARTICLE_URL);
    await settle();

    expect(await loadReadingHistory(historyArea)).toEqual([]);
  });
});

describe('ArticleScreen Focus button', () => {
  it('toggles the shell focus state from the header', async () => {
    const onFocusChange = vi.fn();
    const container = await renderArticle(ARTICLE_URL, undefined, undefined, {
      onFocusChange,
    });
    const focus = [...container.querySelectorAll('button')].find(
      (node) => node.getAttribute('aria-label') === 'Chế độ tập trung',
    );
    expect(focus).toBeDefined();
    expect(focus?.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      focus!.click();
    });
    expect(onFocusChange).toHaveBeenCalledWith(true);
  });

  it('shows the pressed exit state while focused', async () => {
    const container = await renderArticle(ARTICLE_URL, undefined, undefined, {
      focus: true,
      focusRevealed: true,
    });
    const exit = [...container.querySelectorAll('button')].find(
      (node) => node.getAttribute('aria-label') === 'Thoát tập trung',
    );
    expect(exit?.getAttribute('aria-pressed')).toBe('true');
  });

  it('hides the header until an edge tap reveals it, with a corner Focus exit button', async () => {
    const onRevealFocus = vi.fn();
    const onFocusChange = vi.fn();
    const storage = fakeStorage({
      settings: { lookupEnabled: true, aiBtwEnabled: true },
      aiKey: 'key',
    });
    const container = await renderArticle(
      ARTICLE_URL,
      storage,
      undefined,
      { focus: true, focusRevealed: false, onRevealFocus, onFocusChange },
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    expect(container.querySelector('button[aria-label="Quay lại"]')).toBeNull();
    expect(container.querySelector('button[aria-label="Tra từ"]')).toBeNull();
    expect(
      container.querySelector('button[aria-label="Chế độ tập trung"]'),
    ).toBeNull();
    const exit = container.querySelector<HTMLButtonElement>(
      'button[data-focus-exit][aria-label="Thoát tập trung"]',
    );
    expect(exit).not.toBeNull();
    await act(async () => {
      exit!.click();
    });
    expect(onFocusChange).toHaveBeenCalledWith(false);
    // The extra bottom clearance leaves room for the corner exit button
    // below the native WebView frame.
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('style')).toContain('+ 3.5rem');
    const edges = [
      ...container.querySelectorAll<HTMLElement>('[data-focus-edge]'),
    ];
    expect(edges.map((node) => node.getAttribute('data-focus-edge'))).toEqual([
      'top',
      'bottom',
    ]);
    await act(async () => {
      edges[0]!.click();
    });
    expect(onRevealFocus).toHaveBeenCalledTimes(1);
  });

  it('shows the header tools again once Focus is revealed', async () => {
    const storage = fakeStorage({
      settings: { lookupEnabled: true, aiBtwEnabled: true },
      aiKey: 'key',
    });
    const container = await renderArticle(
      ARTICLE_URL,
      storage,
      undefined,
      { focus: true, focusRevealed: true },
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();

    expect(container.querySelector('button[aria-label="Quay lại"]')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Tra từ"]')).not.toBeNull();
    expect(
      container.querySelector('button[aria-label^="Hỏi AI nhanh"]'),
    ).not.toBeNull();
    expect(container.querySelector('[data-focus-edge]')).toBeNull();
  });
});

describe('ArticleScreen header tools and native frame layout', () => {
  const byLabel = (container: HTMLElement, label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

  async function waitForLabel(
    container: HTMLElement,
    label: string,
  ): Promise<HTMLButtonElement | null> {
    for (let i = 0; i < 80; i += 1) {
      const node = byLabel(container, label);
      if (node !== null) return node;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
    return byLabel(container, label);
  }

  it('reserves the shell tab-bar clearance below the native WebView frame', async () => {
    const container = await renderArticle();
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('style')).toContain(
      'padding-bottom: var(--tab-bar-clearance, 0px)',
    );
  });

  it('paints the bottom clearance strip with the page background colour', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    expect(container.querySelector('[data-article-bottom-bg]')).toBeNull();

    await firePageBackground('rgb(255, 255, 255)');
    const strip = container.querySelector<HTMLElement>(
      '[data-article-bottom-bg]',
    );
    expect(strip).not.toBeNull();
    expect(strip?.getAttribute('style')).toContain('background-color');
    expect(strip?.style.backgroundColor).toBe('rgb(255, 255, 255)');

    // Junk or transparent colours from the page are ignored.
    await firePageBackground('transparent');
    expect(container.querySelector('[data-article-bottom-bg]')).toBeNull();
    await firePageBackground('red; background-image: url(x)');
    expect(container.querySelector('[data-article-bottom-bg]')).toBeNull();
  });

  it('drops the open-in-system-browser button from the header', async () => {
    const container = await renderArticle();
    await settle();
    expect(
      container.querySelector(
        'button[aria-label="Mở bằng trình duyệt hệ thống"]',
      ),
    ).toBeNull();
    // Header tools are toggle-gated and present before the page loads.
    expect(byLabel(container, 'Tra từ')).not.toBeNull();
  });

  it('opens manual lookup from the header with the snapshot hide/show pair', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    const trigger = await waitForLabel(container, 'Tra từ');
    expect(trigger).not.toBeNull();
    expect(trigger?.className).toContain('size-11');

    await act(async () => {
      trigger!.click();
    });
    await settle();

    expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
    expect(mocks.lookupSheetProps?.initialText).toBe('');
    expect(snapshotImg(container)).not.toBeNull();

    await act(async () => {
      mocks.lookupSheetProps?.onClose();
    });
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(snapshotImg(container)).toBeNull();
  });

  it('hides Tra từ when lookup is off', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ settings: { lookupEnabled: false } }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();
    expect(byLabel(container, 'Tra từ')).toBeNull();
  });

  it('shows the locked /btw hint when enabled but unconfigured, sending nothing', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({ settings: { aiBtwEnabled: true } }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();
    const trigger = await waitForLabel(
      container,
      'Hỏi AI nhanh (/btw) chưa sẵn sàng',
    );
    expect(trigger).not.toBeNull();
    expect(trigger?.getAttribute('aria-disabled')).toBe('true');
    await act(async () => {
      trigger!.click();
    });
    await settle();

    expect(container.textContent).toContain('Chưa cấu hình');
    expect(mocks.captureSnapshot).not.toHaveBeenCalled();
    expect(mocks.setVisible).not.toHaveBeenCalledWith(false, 180);
  });

  it('hides the AI entry entirely while /btw is off', async () => {
    const container = await renderArticle();
    await firePageLoaded(ARTICLE_URL);
    await settle();
    expect(container.querySelector('button[aria-label^="Hỏi AI nhanh"]')).toBeNull();
  });

  it('opens quick /btw chat from the header, hiding and re-showing the WebView', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { aiBtwEnabled: true },
        aiKey: 'key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();
    const trigger = await waitForLabel(container, 'Hỏi AI nhanh (/btw)');
    expect(trigger).not.toBeNull();

    await act(async () => {
      trigger!.click();
    });
    await settle();

    expect(mocks.captureSnapshot).toHaveBeenCalledTimes(1);
    expect(mocks.setVisible).toHaveBeenCalledWith(false, 180);
    expect(container.textContent).toContain('không kèm video');
    expect(container.querySelector('textarea')?.getAttribute('placeholder')).toBe(
      'Hỏi nhanh…',
    );

    const close = byLabel(container, 'Đóng');
    expect(close).not.toBeNull();
    await act(async () => {
      close!.click();
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
    expect(container.textContent).not.toContain('không kèm video');
  });

  it('routes `/btw …` from the lookup sheet into the same quick chat', async () => {
    const container = await renderArticle(
      ARTICLE_URL,
      fakeStorage({
        settings: { aiBtwEnabled: true },
        aiKey: 'key',
      }),
    );
    await firePageLoaded(ARTICLE_URL);
    await settle();
    const lookup = await waitForLabel(container, 'Tra từ');
    await act(async () => {
      lookup!.click();
    });
    await settle();
    expect(mocks.lookupSheetProps?.onBtwCommand).toBeTypeOf('function');

    await act(async () => {
      mocks.lookupSheetProps?.onBtwCommand?.('what is a riff');
    });
    await settle();

    expect(container.textContent).toContain('không kèm video');
    const close = byLabel(container, 'Đóng');
    await act(async () => {
      close!.click();
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    await settle();
    expect(mocks.setVisible).toHaveBeenCalledWith(true);
  });
});
