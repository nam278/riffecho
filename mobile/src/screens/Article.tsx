/**
 * Article host (#218, mobile spec §6.10): shows the original article
 * page in the plugin's second native WebView, framed into this
 * screen's container with the React header (back + title) always
 * visible. The host component itself only does the native handoff —
 * mount opens the plugin WebView, unmount closes it.
 *
 * Tap-a-word posts back through the bridge and opens the existing
 * LookupSheet; while it is open the plugin HIDES the article
 * WebView (the view stays in the hierarchy — never removed) and
 * re-shows it on close with page state and scroll intact. A native
 * load failure, any native open failure, a failed script injection,
 * or a paragraph probe that finds ~no body swaps to the reader
 * extraction fallback; when that
 * also fails the host shows the error state with the system-browser
 * last resort. In-page links navigate inside the WebView; the
 * header back walks WebView history first (`canGoBack`), then the
 * route back.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { App } from '@capacitor/app';
import { createAiSessionId } from '@riff/lib/ai';
import type { LookupResult } from '@riff/lib/lookup';
import type { RiffStorage } from '@riff/lib/storage';
import { ChevronLeft, ExternalLink, Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import {
  addArticleBrowserListener,
  closeArticleBrowser,
  evaluateArticleScript,
  goBackArticleBrowser,
  openArticleBrowser,
  openArticleInSystemBrowser,
  resizeArticleBrowser,
  setArticleBrowserVisible,
  type ArticleFrame,
} from '@/platform/article-browser';
import { nativeFetch } from '@/platform/native-http';
import {
  articleFallbackReason,
  buildParagraphProbeScript,
  buildTapWordScript,
  parseArticleParagraphs,
  type ArticleParagraph,
} from '@/state/article-inject';
import {
  createMobileLookup,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import type { LookupTtsSettingsSnapshot } from '@/state/lookup-tts';
import { loadReaderArticle, type ReaderArticle } from '@/state/reader-extract';
import { LookupSheet } from './LookupSheet';

type ArticleLookupSettings = LookupSettingsSnapshot &
  LookupTtsSettingsSnapshot;

type Surface = 'webview' | 'reader-loading' | 'reader' | 'failed';

const DEFAULT_LOOKUP_SETTINGS: ArticleLookupSettings = {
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

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function ArticleScreen({
  onBack,
  storage,
  url,
}: {
  onBack: () => void;
  storage: RiffStorage;
  url: string;
}) {
  const [surface, setSurface] = useState<Surface>('webview');
  const [webReady, setWebReady] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const [currentUrl, setCurrentUrl] = useState(url);
  const [reader, setReader] = useState<ReaderArticle | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupWord, setLookupWord] = useState('');
  const [settings, setSettings] =
    useState<ArticleLookupSettings | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const openedRef = useRef(false);
  const probeDecidedRef = useRef(false);
  const fallbackStartedRef = useRef(false);
  // Latest probed paragraphs, kept for the later per-paragraph
  // Dịch/loa tickets (#221/#222) to hook onto; #218 only consumes
  // the count for the fallback decision.
  const paragraphsRef = useRef<ArticleParagraph[]>([]);
  const surfaceRef = useRef(surface);
  surfaceRef.current = surface;
  const canGoBackRef = useRef(canGoBack);
  canGoBackRef.current = canGoBack;
  const lookupOpenRef = useRef(lookupOpen);
  lookupOpenRef.current = lookupOpen;
  const currentUrlRef = useRef(currentUrl);
  currentUrlRef.current = currentUrl;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const lookupSessionId = useMemo(() => createAiSessionId(), []);
  const lookupFn = useMemo<
    (
      text: string,
      onDictionaryReady?: (partial: LookupResult) => void,
    ) => Promise<LookupResult>
  >(() => {
    if (settings === null) {
      return async (): Promise<LookupResult> => {
        throw new Error('Chưa tải cài đặt');
      };
    }
    return createMobileLookup({
      storage,
      settings,
      sessionId: lookupSessionId,
    });
  }, [lookupSessionId, settings, storage]);

  // Settings snapshot for the lookup sheet (same fields the Player
  // binds): dictionary + optional AI gloss, TTS per Cài đặt → AI.
  useEffect(() => {
    let cancelled = false;
    void storage
      .getIndex()
      .then((index) => {
        if (cancelled) return;
        const s = index.settings;
        setSettings({
          translationEnabled: s.translationEnabled,
          translationSource: s.translationSource,
          preferAiOverOnDevice: s.preferAiOverOnDevice,
          aiProvider: s.aiProvider,
          aiModel: s.aiModel,
          aiEffort: s.aiEffort,
          aiManualBaseUrl: s.aiManualBaseUrl,
          aiTtsEnabled: s.aiTtsEnabled,
          aiTtsVoice: s.aiTtsVoice,
          aiTtsModel: s.aiTtsModel,
        });
      })
      .catch(() => {
        if (!cancelled) setSettings(DEFAULT_LOOKUP_SETTINGS);
      });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  const frameOf = useCallback((): ArticleFrame | null => {
    const el = containerRef.current;
    if (el === null) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  }, []);

  const beginFallback = useCallback(async (): Promise<void> => {
    if (fallbackStartedRef.current) return;
    fallbackStartedRef.current = true;
    probeDecidedRef.current = true;
    setLookupOpen(false);
    await closeArticleBrowser().catch(() => undefined);
    openedRef.current = false;
    setSurface('reader-loading');
    const article = await loadReaderArticle({
      url: currentUrlRef.current,
      fetchImpl: nativeFetch,
    });
    if (article !== null) {
      setReader(article);
      setSurface('reader');
    } else {
      setSurface('failed');
    }
  }, []);

  // Injection failures propagate to the caller: a rejected tap or
  // probe script means no tap-word handling and no paragraphs event
  // will ever arrive, so the page must not stay as-is tap-dead.
  const injectScripts = useCallback(async (): Promise<void> => {
    await evaluateArticleScript(buildTapWordScript());
    await evaluateArticleScript(buildParagraphProbeScript());
  }, []);

  // Native handoff: listeners + open on mount, close on unmount.
  useEffect(() => {
    let cancelled = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const track = (promise: Promise<{ remove: () => Promise<void> }>) => {
      void promise
        .then((handle) => {
          if (cancelled) {
            void handle.remove().catch(() => undefined);
          } else {
            handles.push(handle);
          }
        })
        .catch(() => undefined);
    };

    track(
      addArticleBrowserListener('wordTap', ({ word }) => {
        if (word.trim().length === 0) return;
        setLookupWord(word);
        setLookupOpen(true);
      }),
    );
    track(
      addArticleBrowserListener('pageLoaded', ({ url: loadedUrl, title }) => {
        setWebReady(true);
        if (loadedUrl.length > 0) setCurrentUrl(loadedUrl);
        if (title.length > 0) setPageTitle(title);
        void injectScripts().catch(() => {
          // Injection failure -> reader fallback (ticket #218).
          void beginFallback();
        });
      }),
    );
    track(
      addArticleBrowserListener('urlChanged', ({ url: changedUrl, title }) => {
        if (changedUrl.length > 0) setCurrentUrl(changedUrl);
        if (title.length > 0) setPageTitle(title);
      }),
    );
    track(
      addArticleBrowserListener('canGoBackChanged', ({ canGoBack: next }) => {
        setCanGoBack(next);
      }),
    );
    track(
      addArticleBrowserListener('loadFailed', () => {
        // Native load failure always swaps to the reader fallback.
        void beginFallback();
      }),
    );
    track(
      addArticleBrowserListener('paragraphs', (payload) => {
        const paragraphs = parseArticleParagraphs(payload);
        paragraphsRef.current = paragraphs;
        if (probeDecidedRef.current) return;
        if (
          articleFallbackReason({
            loadFailed: false,
            paragraphCount: paragraphs.length,
          }) === 'probe-empty'
        ) {
          void beginFallback();
        } else {
          probeDecidedRef.current = true;
        }
      }),
    );

    const frame = frameOf();
    if (frame === null) {
      // No measurable host frame — nothing to size the native view
      // into, so go straight to the reader surface.
      void beginFallback();
    } else {
      void (async () => {
        try {
          await openArticleBrowser({ url, frame });
          openedRef.current = true;
        } catch {
          // ANY native open failure (plugin missing/not implemented,
          // container unavailable, frame parse) -> reader fallback;
          // stranding on the loading surface can never recover.
          if (!cancelled) {
            void beginFallback();
          }
        }
      })();
    }

    return () => {
      cancelled = true;
      for (const handle of handles) {
        void handle.remove().catch(() => undefined);
      }
      void closeArticleBrowser().catch(() => undefined);
      openedRef.current = false;
    };
    // Mount-only handoff: url is the route's opening address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the native frame glued to the container (rotation, tab bar).
  useEffect(() => {
    if (surface !== 'webview') return;
    const el = containerRef.current;
    if (el === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!openedRef.current) return;
      const frame = frameOf();
      if (frame !== null) {
        void resizeArticleBrowser(frame).catch(() => undefined);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [frameOf, surface]);

  // Sheet over the native WebView: hide (never remove) while open so
  // the page keeps its scroll/state; re-show on close.
  useEffect(() => {
    if (lookupOpen) {
      void setArticleBrowserVisible(false).catch(() => undefined);
    } else if (surface === 'webview' && openedRef.current) {
      void setArticleBrowserVisible(true).catch(() => undefined);
    }
  }, [lookupOpen, surface]);

  // Android hardware back: sheet first, WebView history second,
  // route back last (no-op listener off-Android).
  useEffect(() => {
    let cancelled = false;
    let handle: { remove: () => Promise<void> } | undefined;
    void App.addListener('backButton', () => {
      if (lookupOpenRef.current) {
        setLookupOpen(false);
        return;
      }
      if (surfaceRef.current === 'webview' && canGoBackRef.current) {
        void goBackArticleBrowser()
          .then((result) => setCanGoBack(result.canGoBack))
          .catch(() => undefined);
        return;
      }
      onBackRef.current();
    })
      .then((next) => {
        if (cancelled) {
          void next.remove().catch(() => undefined);
        } else {
          handle = next;
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      void handle?.remove().catch(() => undefined);
    };
  }, []);

  const handleBack = () => {
    if (surface === 'webview' && canGoBack) {
      void goBackArticleBrowser()
        .then((result) => setCanGoBack(result.canGoBack))
        .catch(() => undefined);
      return;
    }
    onBack();
  };

  const openSystemBrowser = () => {
    void openArticleInSystemBrowser(currentUrl).catch(() => undefined);
  };

  const displayTitle =
    pageTitle.trim().length > 0 ? pageTitle : hostnameOf(currentUrl);

  return (
    <div className="flex min-h-0 flex-1 flex-col text-foreground">
      <header
        className="flex items-center gap-1 px-2 pt-2 pb-2"
        ref={headerRef}
      >
        <button
          aria-label="Quay lại"
          className="btn-press grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md"
          onClick={handleBack}
          type="button"
        >
          <ChevronLeft aria-hidden="true" className="size-6" />
        </button>
        <p className="min-w-0 flex-1 truncate text-base font-black">
          {displayTitle}
        </p>
        <button
          aria-label="Mở bằng trình duyệt hệ thống"
          className="btn-press grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md"
          onClick={openSystemBrowser}
          type="button"
        >
          <ExternalLink aria-hidden="true" className="size-5" />
        </button>
      </header>

      {surface === 'webview' ? (
        <div className="relative min-h-0 flex-1" ref={containerRef}>
          {!webReady ? (
            <div
              aria-busy="true"
              className="absolute inset-0 grid place-items-center bg-background"
              role="status"
            >
              <p className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
                <Loader2
                  aria-hidden="true"
                  className="size-4 shrink-0 animate-spin"
                />
                Đang tải bài…
              </p>
            </div>
          ) : null}
        </div>
      ) : surface === 'reader-loading' ? (
        <div className="grid min-h-0 flex-1 place-items-center px-4">
          <p
            aria-busy="true"
            className="flex items-center gap-2 text-sm font-bold text-muted-foreground"
            role="status"
          >
            <Loader2
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
            />
            Đang tải bài…
          </p>
        </div>
      ) : surface === 'reader' && reader !== null ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6">
          <h1 className="text-xl leading-snug font-black">
            {reader.title.length > 0 ? reader.title : displayTitle}
          </h1>
          {reader.images.length > 0 ? (
            <img
              alt={reader.images[0]?.alt ?? ''}
              className="mt-3 w-full rounded-xl border-2 border-foreground object-cover"
              src={reader.images[0]?.src}
            />
          ) : null}
          {reader.paragraphs.map((paragraph, index) => (
            <p className="mt-4 text-base leading-relaxed" key={index}>
              {paragraph}
            </p>
          ))}
          {reader.images.slice(1).map((image) => (
            <img
              alt={image.alt}
              className="mt-4 w-full rounded-xl border-2 border-foreground object-cover"
              key={image.src}
              src={image.src}
            />
          ))}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-start gap-3 px-4 pt-6">
          <p className="text-lg leading-snug font-black" role="alert">
            Không mở được bài này trong app
          </p>
          <p className="text-sm leading-snug font-bold text-muted-foreground">
            Trang gốc bị chặn hoặc tải lỗi, và bản trích đoạn cũng không
            lấy được. Mở bằng trình duyệt hệ thống để đọc tiếp.
          </p>
          <Button
            className="min-h-11 px-4"
            onClick={openSystemBrowser}
            type="button"
          >
            Mở bằng trình duyệt hệ thống
          </Button>
        </div>
      )}

      {lookupOpen && settings !== null ? (
        <LookupSheet
          initialText={lookupWord}
          lookup={lookupFn}
          onBtwCommand={null}
          onClose={() => setLookupOpen(false)}
          storage={storage}
          triggerRef={headerRef}
          ttsSettings={{
            aiProvider: settings.aiProvider,
            aiManualBaseUrl: settings.aiManualBaseUrl,
            aiTtsEnabled: settings.aiTtsEnabled,
            aiTtsVoice: settings.aiTtsVoice,
            aiTtsModel: settings.aiTtsModel,
          }}
        />
      ) : null}
    </div>
  );
}
