/**
 * Lookup overlay for any web page (v1.5). It shares the card and selection
 * hook with the side panel, but reads the outer page's selection instead of
 * transcript text. Settings arrive as props because content scripts cannot
 * read the access-restricted `chrome.storage.local`.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { LookupStack } from '@/features/lookup/components/LookupStack';
import { lookupForPage } from '@/features/lookup/page-lookup-ports';
import { useTextLookup } from '@/features/lookup/hooks/useTextLookup';
import {
  isPageLookupEnabled,
  type PageLookupSettings,
} from '@/lib/lookup-settings';
import { PAGE_SUBTITLE_HOST_MOVED_EVENT } from '@/lib/page-subtitle';
import { resolveTheme, type ResolvedTheme } from '@/lib/theme';
import { cn } from '@/lib/utils';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function canUseTopLayer(stack: HTMLElement): boolean {
  return (
    typeof stack.showPopover === 'function' &&
    typeof stack.hidePopover === 'function'
  );
}

function syncTopLayer(stack: HTMLElement, open: boolean): void {
  if (!canUseTopLayer(stack)) {
    return;
  }
  try {
    const isOpen = stack.matches(':popover-open');
    if (open && !isOpen) {
      stack.showPopover();
    } else if (!open && isOpen) {
      stack.hidePopover();
    }
  } catch {
    // Browsers that refuse the top layer keep the fixed max z-index rule.
  }
}

function reshowTopLayer(stack: HTMLElement): void {
  if (!canUseTopLayer(stack)) {
    return;
  }
  try {
    if (!stack.matches(':popover-open')) {
      return;
    }
    stack.hidePopover();
    stack.showPopover();
  } catch {
    // The fixed max z-index rule remains the fallback.
  }
}

export function PageLookupOverlay({
  settings,
  shadowRoot,
  selectionRoot = null,
  enabled,
  ignoreSelector,
  topLayer = false,
  onVideoPauseForLookup,
  onVideoResumeAfterLookup,
}: {
  settings: PageLookupSettings;
  shadowRoot?: ShadowRoot | null;
  /** Restrict root lookups to this Shadow DOM root (page subtitle strip). */
  selectionRoot?: ShadowRoot | null;
  /** Override the default lookupPage/lookupEnabled gate. */
  enabled?: boolean;
  /** Ignore gestures from another Riff surface (page-wide overlay only). */
  ignoreSelector?: string;
  /**
   * #210: pause the host page's video when a card actually opens
   * (page subtitle strip only). Return true only when it paused a
   * playing video; closing every card (or unmounting) then resumes it.
   * The page-wide overlay passes neither callback and never drives the
   * page's player.
   */
  onVideoPauseForLookup?: () => boolean;
  onVideoResumeAfterLookup?: () => void;
  /**
   * Raise the card stack into the top layer while cards exist. The page
   * subtitle uses this so no player/page stacking context can cover it; the
   * max z-index rule in page-subtitle.css stays as the fallback.
   */
  topLayer?: boolean;
}) {
  const [prefersDark, setPrefersDark] = useState(
    () => window.matchMedia(DARK_QUERY).matches,
  );
  const stackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const sync = () => setPrefersDark(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const resolved: ResolvedTheme = resolveTheme(settings.theme, prefersDark);

  const lookupText = useCallback(
    (text: string) => lookupForPage(text, settings),
    [settings],
  );

  const lookup = useTextLookup({
    enabled: enabled ?? isPageLookupEnabled(settings),
    selection: settings.lookupSelection,
    doubleClick: settings.lookupDoubleClick,
    autoOpen: settings.lookupAutoOpen,
    videoId: null,
    scope: 'page',
    shadowRoot,
    selectionRoot,
    ignoreSelector,
    lookup: lookupText,
  });

  // #210 pause/resume for the subtitle strip: pause when a card enters
  // `loading` (preview chips do not count), resume when the last card
  // closes — only if the pause callback actually paused a playing video.
  const pauseVideoRef = useRef(onVideoPauseForLookup);
  pauseVideoRef.current = onVideoPauseForLookup;
  const resumeVideoRef = useRef(onVideoResumeAfterLookup);
  resumeVideoRef.current = onVideoResumeAfterLookup;
  const lookupPauseSeenRef = useRef<Set<string>>(new Set());
  const pausedByLookupRef = useRef(false);
  const lookupCards = lookup.cards;
  useEffect(() => {
    if (lookupCards.length === 0) {
      lookupPauseSeenRef.current.clear();
      if (pausedByLookupRef.current) {
        pausedByLookupRef.current = false;
        resumeVideoRef.current?.();
      }
      return;
    }
    const seen = lookupPauseSeenRef.current;
    for (const card of lookupCards) {
      if (card.status !== 'loading') continue;
      const key = `${card.id}:${card.generation}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (pauseVideoRef.current?.() === true) {
        pausedByLookupRef.current = true;
      }
    }
  }, [lookupCards]);
  useEffect(
    () => () => {
      if (pausedByLookupRef.current) {
        pausedByLookupRef.current = false;
        resumeVideoRef.current?.();
      }
    },
    [],
  );

  const { closeAll } = lookup;
  useEffect(() => {
    window.addEventListener('popstate', closeAll);
    // YouTube SPA navigation keeps the document alive.
    document.addEventListener('yt-navigate-finish', closeAll);
    return () => {
      window.removeEventListener('popstate', closeAll);
      document.removeEventListener('yt-navigate-finish', closeAll);
    };
  }, [closeAll]);

  useEffect(() => {
    if (!topLayer) {
      return;
    }
    // Moving the shadow host closes a showing popover without a `toggle`
    // event, so the content script tells us to clear the invisible card.
    window.addEventListener(PAGE_SUBTITLE_HOST_MOVED_EVENT, closeAll);
    return () =>
      window.removeEventListener(PAGE_SUBTITLE_HOST_MOVED_EVENT, closeAll);
  }, [closeAll, topLayer]);

  const cardCount = lookup.cards.length;
  useLayoutEffect(() => {
    if (!topLayer) {
      return;
    }
    const stack = stackRef.current;
    if (stack === null) {
      return;
    }
    stack.setAttribute('popover', 'manual');
    syncTopLayer(stack, cardCount > 0);
  }, [cardCount, topLayer]);

  useEffect(() => {
    if (!topLayer) {
      return;
    }
    const keepAboveFullscreen = (): void => {
      // Exiting fullscreen does not add an element above the popover.
      if (document.fullscreenElement === null) {
        return;
      }
      const stack = stackRef.current;
      if (stack === null || !canUseTopLayer(stack)) {
        return;
      }
      try {
        if (!stack.matches(':popover-open')) {
          return;
        }
        const root = stack.getRootNode();
        const active =
          root instanceof ShadowRoot
            ? root.activeElement
            : document.activeElement;
        const selection =
          active instanceof HTMLInputElement ||
          active instanceof HTMLTextAreaElement
            ? active.selectionStart !== null && active.selectionEnd !== null
              ? { start: active.selectionStart, end: active.selectionEnd }
              : null
            : null;
        // The Fullscreen API adds its element to the top layer after the
        // popover; re-showing the manual popover puts it back on top.
        reshowTopLayer(stack);
        if (active instanceof HTMLElement && active.isConnected) {
          active.focus({ preventScroll: true });
          if (
            selection !== null &&
            (active instanceof HTMLInputElement ||
              active instanceof HTMLTextAreaElement)
          ) {
            active.setSelectionRange(selection.start, selection.end);
          }
        }
      } catch {
        // The fixed max z-index rule remains the fallback.
      }
    };
    document.addEventListener('fullscreenchange', keepAboveFullscreen);
    return () =>
      document.removeEventListener('fullscreenchange', keepAboveFullscreen);
  }, [topLayer]);

  return (
    <div
      className={cn('riff-page-lookup font-sans', resolved === 'dark' && 'dark')}
      data-theme-style={settings.themeStyle}
      ref={stackRef}
      style={{ colorScheme: resolved }}
    >
      <LookupStack
        cards={lookup.cards}
        onClose={lookup.close}
        onOpen={lookup.open}
        onRetry={lookup.retry}
        onSubmitQuery={lookup.replaceQuery}
        onTranslateSentence={lookup.translateSentence}
      />
    </div>
  );
}
