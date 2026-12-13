/**
 * Article host (#218, mobile spec §6.10): shows the original article
 * page in the plugin's second native WebView, framed into this
 * screen's container with the React header (back + title) always
 * visible. The host component itself only does the native handoff —
 * mount opens the plugin WebView, unmount closes it.
 *
 * Tap-a-word (and a settled text selection, #220) posts back
 * through the bridge and opens the existing LookupSheet; while it
 * is open the plugin HIDES the article WebView (the view stays in
 * the hierarchy — never removed) and re-shows it on close with page
 * state and scroll intact. The original page is the only reading
 * surface (#220): a native load failure or any native open failure
 * shows the failed state with the system-browser last resort, while
 * a failed script injection or a thin paragraph probe never
 * switches surfaces — the page stays as-is (lookup may be limited).
 * A Google results page gets tap/selection lookup only (no probe).
 * In-page links navigate inside the WebView; the header back walks
 * WebView history first (`canGoBack`), then the route back.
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
import {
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
import { isGoogleSearchPageUrl } from '@/state/reader-url';
import { LookupSheet } from './LookupSheet';

type ArticleLookupSettings = LookupSettingsSnapshot &
  LookupTtsSettingsSnapshot;

type Surface = 'webview' | 'failed';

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
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupWord, setLookupWord] = useState('');
  const [settings, setSettings] =
    useState<ArticleLookupSettings | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const openedRef = useRef(false);
  // Latest probed paragraphs, kept for the later per-paragraph
  // Dịch/loa tickets (#221/#222) to hook onto. The probe result
  // never changes the surface (#220).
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

  // The only non-WebView state (#220): the native page could not be
  // shown at all (load failure / open failure / no host frame).
  // Close the native view so its surface cannot cover the React
  // error state, and offer the system browser as the last resort.
  const showFailed = useCallback((): void => {
    setLookupOpen(false);
    void closeArticleBrowser().catch(() => undefined);
    openedRef.current = false;
    setSurface('failed');
  }, []);

  // A Google results page (#220) gets tap/selection lookup only: it
  // is not an article, so no paragraph probe runs there (no
  // Dịch/loa readiness to feed). Decided per load from the loaded
  // URL; tapping a result navigates to the article URL, whose load
  // then gets the full tap + probe treatment. Injection failures
  // propagate to the caller, which keeps the original page as-is.
  const injectScripts = useCallback(async (loadedUrl: string): Promise<void> => {
    await evaluateArticleScript(buildTapWordScript());
    if (!isGoogleSearchPageUrl(loadedUrl)) {
      await evaluateArticleScript(buildParagraphProbeScript());
    }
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
        const effectiveUrl =
          loadedUrl.length > 0 ? loadedUrl : currentUrlRef.current;
        if (loadedUrl.length > 0) {
          currentUrlRef.current = loadedUrl;
          setCurrentUrl(loadedUrl);
        }
        if (title.length > 0) setPageTitle(title);
        void injectScripts(effectiveUrl).catch(() => {
          // Injection failure keeps the original page as-is (#220):
          // tap/selection lookup may be limited on this page, but
          // the reading surface never switches.
        });
      }),
    );
    track(
      addArticleBrowserListener('urlChanged', ({ url: changedUrl, title }) => {
        if (changedUrl.length > 0) {
          currentUrlRef.current = changedUrl;
          setCurrentUrl(changedUrl);
        }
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
        showFailed();
      }),
    );
    track(
      addArticleBrowserListener('paragraphs', (payload) => {
        // Probe readiness for the later per-paragraph tickets only;
        // the result never changes the surface (#220).
        paragraphsRef.current = parseArticleParagraphs(payload);
      }),
    );

    const frame = frameOf();
    if (frame === null) {
      // No measurable host frame — nothing to size the native view
      // into, so go straight to the failed state.
      showFailed();
    } else {
      void (async () => {
        try {
          await openArticleBrowser({ url, frame });
          openedRef.current = true;
        } catch {
          // ANY native open failure (plugin missing/not implemented,
          // container unavailable, frame parse) -> failed state;
          // stranding on the loading surface can never recover.
          if (!cancelled) {
            showFailed();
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
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-start gap-3 px-4 pt-6">
          <p className="text-lg leading-snug font-black" role="alert">
            Không mở được bài này trong app
          </p>
          <p className="text-sm leading-snug font-bold text-muted-foreground">
            Trang gốc bị chặn hoặc không tải được trong app. Mở bằng
            trình duyệt hệ thống để đọc tiếp.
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
