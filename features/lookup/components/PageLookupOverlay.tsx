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
import { SentenceExplainCard } from '@/features/lookup/components/SentenceExplainCard';
import { explainForPage, lookupForPage } from '@/features/lookup/page-lookup-ports';
import { useTextLookup } from '@/features/lookup/hooks/useTextLookup';
import {
  isPageLookupEnabled,
  type PageLookupSettings,
} from '@/lib/lookup-settings';
import type { LookupAnchor } from '@/lib/lookup';
import { PAGE_SUBTITLE_HOST_MOVED_EVENT } from '@/lib/page-subtitle';
import {
  normalizeSentenceSelection,
  resolveSentenceExplainRoute,
} from '@/lib/sentence-explain';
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
  onCardsOpen,
  onCardsGone,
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
  /** A card, a preview chip or the explain offer opened. */
  onCardsOpen?: () => void;
  /** The last of them closed, or the overlay went with one still open. */
  onCardsGone?: () => void;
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
  const pageLookupEnabled = enabled ?? isPageLookupEnabled(settings);

  const lookupText = useCallback(
    (text: string) => lookupForPage(text, settings),
    [settings],
  );

  // Sentence explanation offer (#236): a settled sentence-like
  // selection routes to the anchored offer instead of a lookup card,
  // but only while the background's key-presence probe says AI is
  // configured. No probe here and no network before the learner taps
  // "Giải thích câu này" — the background owns the request.
  const [sentenceExplain, setSentenceExplain] = useState<{
    sentence: string;
    anchor: LookupAnchor;
    parentCardId: string | null;
  } | null>(null);
  const routeSelection = useCallback(
    async (
      text: string,
      anchor: LookupAnchor,
      parentCardId: string | null,
    ): Promise<'explain' | 'lookup'> => {
      if (
        resolveSentenceExplainRoute({
          text,
          aiConfigured: settings.aiConfigured,
        }) === 'lookup'
      ) {
        return 'lookup';
      }
      setSentenceExplain({
        sentence: normalizeSentenceSelection(text),
        anchor,
        parentCardId,
      });
      return 'explain';
    },
    [settings.aiConfigured],
  );

  const lookup = useTextLookup({
    enabled: pageLookupEnabled,
    selection: settings.lookupSelection,
    doubleClick: settings.lookupDoubleClick,
    autoOpen: settings.lookupAutoOpen,
    videoId: null,
    scope: 'page',
    shadowRoot,
    selectionRoot,
    ignoreSelector,
    lookup: lookupText,
    onSelection: routeSelection,
    explainOpen: sentenceExplain !== null,
  });

  // #210 pause/resume for the subtitle strip: pause when a card enters
  // `loading` (preview chips do not count), resume when the last card
  // closes — only if the pause callback actually paused a playing video.
  // The explain offer (#236) pauses on open and hands ownership to the
  // lookup card when the learner switches with "Tra từ cụm này", so
  // playback never resumes between the two.
  const pauseVideoRef = useRef(onVideoPauseForLookup);
  pauseVideoRef.current = onVideoPauseForLookup;
  const resumeVideoRef = useRef(onVideoResumeAfterLookup);
  resumeVideoRef.current = onVideoResumeAfterLookup;
  const lookupPauseSeenRef = useRef<Set<string>>(new Set());
  const pausedByLookupRef = useRef(false);
  const pausedByExplainRef = useRef(false);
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
  useEffect(() => {
    if (sentenceExplain !== null) {
      if (!pausedByExplainRef.current && pauseVideoRef.current?.() === true) {
        pausedByExplainRef.current = true;
      }
      return;
    }
    if (pausedByExplainRef.current) {
      pausedByExplainRef.current = false;
      resumeVideoRef.current?.();
    }
  }, [sentenceExplain]);
  useEffect(
    () => () => {
      if (pausedByLookupRef.current) {
        pausedByLookupRef.current = false;
        resumeVideoRef.current?.();
      }
      if (pausedByExplainRef.current) {
        pausedByExplainRef.current = false;
        resumeVideoRef.current?.();
      }
    },
    [],
  );

  const closeSentenceExplain = useCallback(() => {
    setSentenceExplain(null);
  }, []);
  const lookupFromSentenceExplain = useCallback(() => {
    if (sentenceExplain === null) return;
    // Transfer the pause ownership before the offer unmounts, so its
    // close effect does not resume while the lookup card is opening.
    if (pausedByExplainRef.current) {
      pausedByExplainRef.current = false;
      pausedByLookupRef.current = true;
    }
    const { sentence, anchor, parentCardId } = sentenceExplain;
    setSentenceExplain(null);
    if (parentCardId === null) {
      lookup.submitRoot(sentence, anchor, false);
    } else {
      lookup.submitChild(parentCardId, sentence, anchor);
    }
  }, [lookup, sentenceExplain]);

  // The offer is anchored to a viewport rect, so it must not float
  // over different text after the page/strip scrolls. Scrolling inside
  // the card itself (long answer) is allowed.
  useEffect(() => {
    if (sentenceExplain === null) return;
    const onScroll = (event: Event) => {
      const insideCard = event
        .composedPath()
        .some(
          (node) =>
            node instanceof HTMLElement &&
            node.hasAttribute('data-sentence-explain'),
        );
      if (!insideCard) setSentenceExplain(null);
    };
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [sentenceExplain]);

  // A key/provider change, lookup disabled or AI config removed closes
  // an open offer instead of leaving a dead card on the page.
  useEffect(() => {
    if (!settings.aiConfigured || !pageLookupEnabled) {
      setSentenceExplain(null);
    }
  }, [pageLookupEnabled, settings.aiConfigured]);

  const { closeAll } = lookup;
  useEffect(() => {
    const closeCards = () => {
      closeAll();
      setSentenceExplain(null);
    };
    window.addEventListener('popstate', closeCards);
    // YouTube SPA navigation keeps the document alive.
    document.addEventListener('yt-navigate-finish', closeCards);
    return () => {
      window.removeEventListener('popstate', closeCards);
      document.removeEventListener('yt-navigate-finish', closeCards);
    };
  }, [closeAll]);

  useEffect(() => {
    if (!topLayer) {
      return;
    }
    // Moving the shadow host closes a showing popover without a `toggle`
    // event, so the content script tells us to clear the invisible card.
    const closeCards = () => {
      closeAll();
      setSentenceExplain(null);
    };
    window.addEventListener(PAGE_SUBTITLE_HOST_MOVED_EVENT, closeCards);
    return () =>
      window.removeEventListener(PAGE_SUBTITLE_HOST_MOVED_EVENT, closeCards);
  }, [closeAll, topLayer]);

  const openCardCount = lookup.cards.length + (sentenceExplain === null ? 0 : 1);
  // A preview chip counts: it takes the pause over from the explain offer.
  const cardsOpen = openCardCount > 0;
  const cardsOpenRef = useRef(onCardsOpen);
  cardsOpenRef.current = onCardsOpen;
  const cardsGoneRef = useRef(onCardsGone);
  cardsGoneRef.current = onCardsGone;
  useEffect(() => {
    if (!cardsOpen) return;
    cardsOpenRef.current?.();
    return () => cardsGoneRef.current?.();
  }, [cardsOpen]);
  useLayoutEffect(() => {
    if (!topLayer) {
      return;
    }
    const stack = stackRef.current;
    if (stack === null) {
      return;
    }
    stack.setAttribute('popover', 'manual');
    syncTopLayer(stack, openCardCount > 0);
  }, [openCardCount, topLayer]);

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
      />
      {sentenceExplain !== null ? (
        <SentenceExplainCard
          anchor={sentenceExplain.anchor}
          depth={lookup.cards.length}
          onClose={closeSentenceExplain}
          onExplain={() => explainForPage(sentenceExplain.sentence)}
          onLookup={lookupFromSentenceExplain}
          sentence={sentenceExplain.sentence}
        />
      ) : null}
    </div>
  );
}
