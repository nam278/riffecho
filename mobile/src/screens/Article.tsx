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
 * state and scroll intact. Right before hiding, a JPEG snapshot of
 * the visible page is captured, pre-decoded, and painted in this
 * container behind the sheet (dimmed by the sheet scrim; no CSS
 * blur filter — its first raster lag flashed the container dark),
 * so hiding never leaves a blank area; a failed/timed-out or
 * mostly-black (unrasterized tiles right after a scroll) capture
 * simply leaves the plain
 * container. The original page is the only reading
 * surface (#220): a native load failure or any native open failure
 * shows the failed state with the system-browser last resort, while
 * a failed script injection or a thin paragraph probe never
 * switches surfaces — the page stays as-is (lookup may be limited).
 * A paragraph **Dịch** tap (#221) posts back through the bridge and
 * translates exactly that paragraph EN→VI under Hard rule 11 (AI
 * only when the effective source is AI; otherwise a visible reason
 * at the paragraph and zero network), rendered right under the
 * paragraph on the original page. Translations cache in memory for
 * the reading session only — a new document load discards them and
 * nothing is written to storage. The same row's **loa** chip (#223)
 * speaks exactly the tapped paragraph through the shared lookup
 * TTS path (`synthesizeMobileLookupTts` + `playLookupPronunciation`:
 * Gemini only when AI TTS is enabled in settings, on-device voice
 * otherwise/on any failure — zero TTS network while disabled);
 * tapping again stops, tapping another paragraph switches, and
 * navigation/unmount/epoch bumps stop it host-side. A speak arriving
 * while a sheet hides the WebView is dropped (no visible chip could
 * have been tapped, and audio behind the sheet would compete with
 * the sheet's own speaker); opening a sheet stops current speech.
 * No audio or transcript is persisted anywhere. A settled
 * selection that reads as a sentence (#222, pure detector in
 * `state/article-explain`) is
 * offered the one-shot BYOK "Giải thích câu này" sheet instead when
 * AI is configured (the no-network probe); non-sentence selections
 * and selections while AI is unconfigured keep the #220 lookup
 * path byte-identical, while a sentence-like pick whose document
 * moved on (or whose explain sheet is already open) is dropped
 * instead of opening a sheet over the new page / the explain
 * sheet. A Google results page gets
 * tap/selection lookup only (no probe, no Dịch buttons). Article
 * pages also get the cosmetic-only ad-hide sheet (#227):
 * `display:none` via conservative selectors in the same injection
 * layer — no request blocking, and a failed injection leaves the
 * original page untouched like every other script here.
 * In-page links navigate inside the WebView; the header back walks
 * WebView history first (`canGoBack`), then the route back. Every
 * successful load (`pageLoaded`, final URL + document title from the
 * native event) also records the article in the local reading
 * history (#224) when a history area is wired — deduped by URL,
 * newest first, cap 30; Google search pages and exact preset
 * homepages are excluded inside `recordReadingHistory`, and a
 * storage failure never affects the reading surface.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useBackDismiss } from '@/app/use-back';
import { createAiSessionId } from '@riff/lib/ai';
import type { LookupResult } from '@riff/lib/lookup';
import type { RiffStorage } from '@riff/lib/storage';
import {
  ChevronLeft,
  ExternalLink,
  Focus,
  Loader2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import {
  addArticleBrowserListener,
  captureArticleSnapshot,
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
import { mobileLocalTts } from '@/platform/kitten-tts';
import {
  addOnDeviceSpeechEndListener,
  speakOnDeviceWithId,
  stopOnDeviceSpeech,
} from '@/platform/speech-synthesis';
import { playBase64Audio, unlockAudioContext } from '@/platform/tts-playback';
import {
  ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS,
  buildCosmeticAdHideScript,
  buildParagraphActionsScript,
  buildParagraphProbeScript,
  buildParagraphSpeakStateScript,
  buildParagraphTranslationResultScript,
  buildTapWordScript,
  parseArticleParagraphs,
  parseParagraphAction,
  type ArticleParagraph,
  type ParagraphAction,
  type ParagraphActionState,
} from '@/state/article-inject';
import { createArticleParagraphSpeaker } from '@/state/article-speak';
import {
  probeAiConfigured,
  type AiProbeResolution,
} from '@/state/ai-config';
import {
  explainArticleSentence,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
} from '@/state/article-explain';
import {
  createArticleParagraphCache,
  translateArticleParagraph,
} from '@/state/article-translate';
import {
  createMobileLookup,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import {
  synthesizeMobileLookupTts,
  type LookupTtsSettingsSnapshot,
} from '@/state/lookup-tts';
import {
  recordReadingHistory,
  type ReadingHistoryStore,
} from '@/state/reader-history';
import { isGoogleSearchPageUrl } from '@/state/reader-url';
import { POPUP_BTW_SYSTEM_PROMPT } from '@/state/btw';
import { useBtwChat } from '@/state/use-btw-chat';
import { useBtwVoice } from '@/state/use-btw-voice';
import { ArticleExplainSheet } from './ArticleExplainSheet';
import { BtwSheet } from './BtwSheet';
import { LookupSheet } from './LookupSheet';

type ArticleLookupSettings = LookupSettingsSnapshot &
  LookupTtsSettingsSnapshot & {
    /** Header Tra từ entry (same gate as the Player). */
    lookupEnabled: boolean;
    /** Header Hỏi AI entry (`/btw`, quick chat without video). */
    aiBtwEnabled: boolean;
  };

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
  kittenTtsVoice: 'Eleanor',
  lookupEnabled: true,
  aiBtwEnabled: false,
};

/**
 * Snapshot capture budget: hiding the WebView never waits longer.
 * Sized for the Android PixelCopy + optional fallback path on
 * slower real devices. Must exceed the native 1.8s settle by a
 * margin: this timer starts before the bridge dispatch (and
 * before the native timer is posted on the UI thread), so equal
 * budgets would expire the host race just before a slow native
 * capture settles. On expiry the sheet opens over the plain
 * container exactly as before.
 */
const SNAPSHOT_TIMEOUT_MS = 2100;

/**
 * Snapshot preload budget: the captured JPEG is decoded BEFORE the
 * native view hides (it still covers the container then, so the
 * wait is invisible). Without this the hide can win the race
 * against the <img> decode and the container flashes blank/black
 * behind the sheet for a frame or two. Decode of a ≤720px JPEG is
 * normally a few ms; the bound only guards a pathological hang —
 * on expiry the sheet opens over the plain container as before.
 */
const SNAPSHOT_DECODE_TIMEOUT_MS = 250;

/**
 * Crossfade budget for hiding the native view over the snapshot:
 * the plugin animates the WebView's alpha out over exactly this
 * long while the snapshot <img> fades in beneath (`.article-
 * snapshot-in`, same 180ms) — a hard cut from the live page to
 * the softer capture reads as a flash. Keep the two in sync.
 */
const SNAPSHOT_FADE_MS = 180;

/** Resolves once the data URL has decoded (or failed to). Never rejects. */
function preloadSnapshotImage(dataUrl: string): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (): void => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const img = new Image();
    img.onload = done;
    img.onerror = done;
    img.src = dataUrl;
    if (typeof img.decode === 'function') {
      img.decode().then(done, done);
    }
  });
}

/**
 * Paragraph TTS cap (#223): the shared capture cap
 * (`ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS` in `article-inject.ts`,
 * interpolated into both injected `MAX_CHARS` builders) is passed
 * through the shared lookup synthesize seam so the AI voice reads
 * the full captured paragraph. Lookup itself keeps the seam's
 * 500-char default.
 */

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function ArticleScreen({
  historyArea,
  onBack,
  onFocusChange,
  onRevealFocus,
  focus = false,
  focusRevealed = false,
  storage,
  url,
}: {
  /**
   * Reading-history area (#224); absent skips recording (existing
   * mounts/tests keep the exact pre-#224 behavior).
   */
  historyArea?: ReadingHistoryStore;
  onBack: () => void;
  /** Focus hides this header and the shell's bottom tabs (owner 2027-01-02). */
  onFocusChange?: (focus: boolean) => void;
  /** Edge tap while Focus is on shows the header and bottom tabs again. */
  onRevealFocus?: () => void;
  focus?: boolean;
  focusRevealed?: boolean;
  storage: RiffStorage;
  url: string;
}) {
  const chromeHidden = focus && !focusRevealed;
  const [surface, setSurface] = useState<Surface>('webview');
  const [webReady, setWebReady] = useState(false);
  const [canGoBack, setCanGoBack] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const [currentUrl, setCurrentUrl] = useState(url);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupWord, setLookupWord] = useState('');
  // Quick `/btw` chat from the header (like Home's quick chat: no video
  // context, in-memory only, closes/re-shows the native page like sheets).
  const [btwSheetOpen, setBtwSheetOpen] = useState(false);
  const [btwHintOpen, setBtwHintOpen] = useState(false);
  const [btwProbe, setBtwProbe] = useState<AiProbeResolution | null>(null);
  const btwTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lookupTriggerRef = useRef<HTMLButtonElement | null>(null);
  // Sentence-explanation offer (#222): mutually exclusive with the
  // lookup sheet by construction — the probe-gated routing in
  // `handlePickedText` picks exactly one surface per selection.
  const [explainOpen, setExplainOpen] = useState(false);
  const [explainSentence, setExplainSentence] = useState('');
  // Whether the open offer may switch to lookup. Selection offers can
  // (the learner picked a phrase); the per-paragraph chip explains a
  // whole paragraph, where a multi-word lookup of the same text would
  // be a dead end, so it hides the secondary action.
  const [explainAllowLookup, setExplainAllowLookup] = useState(true);
  // Page snapshot painted behind an open sheet (#220 follow-up);
  // null renders the plain container (capture unavailable).
  const [sheetSnapshot, setSheetSnapshot] = useState<string | null>(null);
  const [settings, setSettings] =
    useState<ArticleLookupSettings | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const openedRef = useRef(false);
  // Latest probed paragraphs (#220 probe; consumed by #221 Dịch
  // taps to validate the index↔text mapping). The probe result
  // never changes the surface (#220).
  const paragraphsRef = useRef<ArticleParagraph[]>([]);
  // Reading-session paragraph translations (#221): index+source-text
  // keyed, cleared on every document load, never persisted.
  const paragraphCache = useMemo(() => createArticleParagraphCache(), []);
  const translatingIndexesRef = useRef(new Set<number>());
  // Generation guard for in-flight snapshot captures: bumped by
  // pageLoaded, urlChanged, showFailed and unmount, so a capture
  // that resolves after the page navigated/failed or the screen
  // unmounted is dropped instead of painting a stale snapshot,
  // opening the sheet over the new page, or hiding the singleton
  // plugin's WebView out from under a newer screen.
  const sheetEpochRef = useRef(0);
  const mountedRef = useRef(false);
  const surfaceRef = useRef(surface);
  surfaceRef.current = surface;
  const lookupOpenRef = useRef(lookupOpen);
  lookupOpenRef.current = lookupOpen;
  const explainOpenRef = useRef(explainOpen);
  explainOpenRef.current = explainOpen;
  const btwSheetOpenRef = useRef(btwSheetOpen);
  btwSheetOpenRef.current = btwSheetOpen;
  const currentUrlRef = useRef(currentUrl);
  currentUrlRef.current = currentUrl;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const historyAreaRef = useRef(historyArea);
  historyAreaRef.current = historyArea;
  // Serializes #224 record read-modify-writes so rapid successive
  // loads (redirect chain, tap-through) cannot lose entries to a
  // stale read racing a newer write.
  const historyChainRef = useRef<Promise<void>>(Promise.resolve());

  // Per-paragraph loa speaker (#223): the exact lookup speak path —
  // Gemini TTS (shared settings, gated inside
  // `synthesizeMobileLookupTts`) → Web Audio, on-device voice on any
  // fallback. Settings are read at tap time via `settingsRef`, like
  // the translate/explain handlers. Chip states are pushed back
  // into the article page; a stopped speaker evaluates harmlessly
  // on a page whose helper is not installed yet.
  const paragraphSpeaker = useMemo(
    () =>
      createArticleParagraphSpeaker({
        requestTts: (text) =>
          synthesizeMobileLookupTts(text, {
            storage,
            settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
            fetchImpl: nativeFetch,
            maxLength: ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS,
            localTts: mobileLocalTts,
          }),
        unlockAudio: unlockAudioContext,
        playGemini: (context, audioBase64) =>
          playBase64Audio(context, audioBase64),
        speakOnDevice: speakOnDeviceWithId,
        stopOnDevice: stopOnDeviceSpeech,
        onDeviceSpeechEnd: addOnDeviceSpeechEndListener,
        onStateChange: (index, state) => {
          void evaluateArticleScript(
            buildParagraphSpeakStateScript({ index, state }),
          ).catch(() => undefined);
        },
      }),
    [storage],
  );

  const lookupSessionId = useMemo(() => createAiSessionId(), []);
  const articleTranslateSessionId = useMemo(() => createAiSessionId(), []);
  const articleExplainSessionId = useMemo(() => createAiSessionId(), []);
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
  // binds): dictionary + optional AI gloss, TTS per Cài đặt → Luyện tập.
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
          kittenTtsVoice: s.kittenTtsVoice,
          lookupEnabled: s.lookupEnabled ?? true,
          aiBtwEnabled: s.aiBtwEnabled ?? false,
        });
      })
      .catch(() => {
        if (!cancelled) setSettings(DEFAULT_LOOKUP_SETTINGS);
      });
    return () => {
      cancelled = true;
    };
  }, [storage]);

  // Key-presence probe for the header's Hỏi AI entry (no catalog fetch).
  useEffect(() => {
    if (settings === null) {
      setBtwProbe(null);
      return;
    }
    let cancelled = false;
    void probeAiConfigured({
      storage,
      settings: {
        aiProvider: settings.aiProvider,
        aiModel: settings.aiModel,
        aiEffort: settings.aiEffort,
        aiManualBaseUrl: settings.aiManualBaseUrl,
      },
    }).then((resolution) => {
      if (!cancelled) setBtwProbe(resolution);
    });
    return () => {
      cancelled = true;
    };
  }, [settings, storage]);

  const btwConfigured = btwProbe?.configured ?? false;
  const btwProviderLabel = btwProbe?.providerLabel ?? 'AI';
  const btwAvailable =
    settings !== null && settings.aiBtwEnabled && btwConfigured;
  const btwLockedHint =
    settings !== null && !settings.aiBtwEnabled
      ? 'Chưa bật /btw. Vào Cài đặt → AI và bật “Bật /btw hỏi AI”, rồi cấu hình key/model.'
      : `Chưa cấu hình ${btwProviderLabel}. Thêm API key (hoặc Base URL + Model ID) trong Cài đặt → AI.`;
  const btw = useBtwChat({
    videoId: '',
    storage,
    aiSettings: {
      aiProvider: settings?.aiProvider ?? 'gemini',
      aiModel: settings?.aiModel ?? '',
      aiEffort: settings?.aiEffort ?? '',
      aiManualBaseUrl: settings?.aiManualBaseUrl ?? '',
    },
    title: null,
    channel: null,
    activeSegment: null,
    segments: null,
    systemPrompt: POPUP_BTW_SYSTEM_PROMPT,
  });
  const btwVoice = useBtwVoice(storage, {
    open: btwSheetOpen,
    draft: btw.conversation.draft,
    onDraftChange: btw.setDraft,
    disabled: btw.conversation.status === 'loading',
  });

  const frameOf = useCallback((): ArticleFrame | null => {
    const el = containerRef.current;
    if (el === null) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  }, []);

  // Sheet-over-WebView pair, centralized so future sheets (Dịch
  // result #221, explain #222) reuse the same hide/show: capture
  // FIRST while the native view is still visible, paint the
  // snapshot behind the sheet, then hide (never remove) the view
  // so page state and scroll survive. The hide is dispatched but
  // NOT awaited: awaiting the bridge round-trip only delayed the
  // sheet past the native view actually hiding, so the tap felt
  // dead (and the sheet then popped). Capture failure or timeout
  // never blocks or breaks hiding — the plain container shows
  // instead. Closing re-shows the live WebView, then drops the
  // snapshot.
  // Returns false when the world moved during the capture (epoch
  // bumped, surface left the WebView, or unmounted): the caller must
  // then skip opening the sheet, and the snapshot is dropped without
  // touching the singleton plugin's visibility.
  const hideArticleForSheet = useCallback(async (): Promise<boolean> => {
    const epoch = sheetEpochRef.current;
    let snapshot: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), SNAPSHOT_TIMEOUT_MS);
      });
      snapshot = await Promise.race([captureArticleSnapshot(), timeout]);
    } catch {
      snapshot = null;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
    const snapshotStale = (): boolean =>
      epoch !== sheetEpochRef.current ||
      !mountedRef.current ||
      surfaceRef.current !== 'webview';
    if (snapshotStale()) return false;
    if (snapshot !== null) {
      // Decode the backdrop while the native view still covers the
      // container: hiding first would flash the un-decoded gap.
      let decodeTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const decodeBudget = new Promise<void>((resolve) => {
          decodeTimer = setTimeout(resolve, SNAPSHOT_DECODE_TIMEOUT_MS);
        });
        await Promise.race([preloadSnapshotImage(snapshot), decodeBudget]);
      } finally {
        if (decodeTimer !== undefined) clearTimeout(decodeTimer);
      }
      if (snapshotStale()) return false;
    }
    setSheetSnapshot(snapshot);
    void setArticleBrowserVisible(false, SNAPSHOT_FADE_MS).catch(
      () => undefined,
    );
    return true;
  }, []);

  const showArticleAfterSheet = useCallback(async (): Promise<void> => {
    if (surfaceRef.current === 'webview' && openedRef.current) {
      await setArticleBrowserVisible(true).catch(() => undefined);
    }
    setSheetSnapshot(null);
  }, []);

  const openLookupForWord = useCallback(
    async (word: string): Promise<void> => {
      setLookupWord(word);
      if (!(await hideArticleForSheet())) return;
      // #223: paragraph speech must not keep sounding behind the
      // sheet (its chip is hidden and cannot be tapped to stop).
      paragraphSpeaker.stop();
      setLookupOpen(true);
    },
    [hideArticleForSheet, paragraphSpeaker],
  );

  const closeLookupSheet = useCallback(async (): Promise<void> => {
    setLookupOpen(false);
    await showArticleAfterSheet();
  }, [showArticleAfterSheet]);

  // Sentence-explanation offer (#222): same snapshot/hide pair as
  // the lookup sheet. The detector + probe routing lives in
  // `handlePickedText` below; this only opens/closes the sheet.
  const openExplainForSentence = useCallback(
    async (sentence: string, allowLookup = true): Promise<void> => {
      setExplainSentence(sentence);
      setExplainAllowLookup(allowLookup);
      if (!(await hideArticleForSheet())) return;
      // #223: same stop-on-sheet-open as the lookup sheet above.
      paragraphSpeaker.stop();
      setExplainOpen(true);
    },
    [hideArticleForSheet, paragraphSpeaker],
  );

  const closeExplainSheet = useCallback(async (): Promise<void> => {
    setExplainOpen(false);
    setExplainAllowLookup(true);
    await showArticleAfterSheet();
  }, [showArticleAfterSheet]);

  // Header Tra từ (manual lookup): same snapshot/hide/show pair as the
  // picked-text path. Before the page's WebView is open there is nothing
  // to hide, so the sheet simply opens over the loading container.
  const openLookupManual = useCallback(async (): Promise<void> => {
    if (
      lookupOpenRef.current ||
      explainOpenRef.current ||
      btwSheetOpenRef.current
    ) {
      return;
    }
    if (surfaceRef.current === 'webview' && openedRef.current) {
      if (!(await hideArticleForSheet())) return;
    }
    paragraphSpeaker.stop();
    setLookupWord('');
    setLookupOpen(true);
  }, [hideArticleForSheet, paragraphSpeaker]);

  // Header Hỏi AI: quick `/btw` chat with no video context, mirroring
  // Home's quick chat. Unconfigured keeps the locked hint (no request).
  const openBtwChat = useCallback(
    async (
      question = '',
      trigger: HTMLButtonElement | null = null,
    ): Promise<void> => {
      if (!btwAvailable) {
        setBtwHintOpen(true);
        return;
      }
      if (
        lookupOpenRef.current ||
        explainOpenRef.current ||
        btwSheetOpenRef.current
      ) {
        return;
      }
      if (surfaceRef.current === 'webview' && openedRef.current) {
        if (!(await hideArticleForSheet())) return;
      }
      if (trigger !== null) btwTriggerRef.current = trigger;
      paragraphSpeaker.stop();
      setBtwHintOpen(false);
      btw.openWith(question);
      setBtwSheetOpen(true);
    },
    [btw, btwAvailable, hideArticleForSheet, paragraphSpeaker],
  );

  const closeBtwSheet = useCallback(async (): Promise<void> => {
    setBtwSheetOpen(false);
    await showArticleAfterSheet();
  }, [showArticleAfterSheet]);

  // Offer → lookup switch (#222 coexistence): the WebView stays
  // hidden behind the already-painted snapshot, so swapping sheets
  // needs no show/re-hide round-trip and can never double-open.
  const lookupFromExplain = useCallback((sentence: string): void => {
    setExplainOpen(false);
    setExplainAllowLookup(true);
    setLookupWord(sentence);
    setLookupOpen(true);
  }, []);

  // One-shot explanation request wired into the sheet (#222): the
  // settings snapshot is read at tap time, and the transport path
  // re-probes/re-resolves config itself (zero network while AI is
  // unconfigured) — see `explainArticleSentence`.
  const requestSentenceExplanation = useCallback(
    (signal?: AbortSignal) =>
      explainArticleSentence({
        text: explainSentence,
        settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
        storage,
        sessionId: articleExplainSessionId,
        // A paragraph chip explains the full captured paragraph
        // (1,000-char capture cap); selection offers keep the shared
        // 500-char selection cap.
        ...(explainAllowLookup
          ? {}
          : { maxChars: ARTICLE_PARAGRAPH_CAPTURE_MAX_CHARS }),
        signal,
      }),
    [articleExplainSessionId, explainAllowLookup, explainSentence, storage],
  );

  // Picked-text routing (#222 coexistence with #220): a tap-word
  // never reads as sentence-like, so it reaches lookup with no
  // probe and no delay. Only a sentence-like selection pays the
  // no-network key-presence probe; configured AI offers the
  // explanation sheet and anything else — unconfigured, probe
  // failure — falls through to the exact #220 lookup open with
  // the original picked text. Two picks are dropped outright
  // instead: one whose document moved on during the probe, and
  // one arriving while the explain sheet is already open (S3 —
  // falling through there would open LookupSheet over it). On a
  // Google results page (§6.10) the sentence branch never runs —
  // not even the probe — and the pick goes straight to lookup.
  const handlePickedText = useCallback(
    async (word: string): Promise<void> => {
      if (btwSheetOpenRef.current) return;
      const text = normalizeSentenceSelection(word);
      if (
        isSentenceLikeSelection(text) &&
        !isGoogleSearchPageUrl(currentUrlRef.current)
      ) {
        const epoch = sheetEpochRef.current;
        let configured = false;
        try {
          const probe = await probeAiConfigured({
            storage,
            settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
          });
          configured = probe.configured;
        } catch {
          configured = false;
        }
        // The pick belonged to the page that was showing when it
        // settled; if the document moved on (or the screen died)
        // during the probe, drop it instead of opening any sheet
        // over the new page.
        if (epoch !== sheetEpochRef.current || !mountedRef.current) {
          return;
        }
        // #222 S3: a sentence-like pick arriving while the explain
        // sheet is already open is dropped — falling through to
        // `openLookupForWord` below would open LookupSheet on top
        // of the explain sheet (double sheets).
        if (explainOpenRef.current) {
          return;
        }
        if (
          configured &&
          surfaceRef.current === 'webview' &&
          !lookupOpenRef.current &&
          !explainOpenRef.current &&
          !btwSheetOpenRef.current
        ) {
          await openExplainForSentence(text);
          return;
        }
      }
      await openLookupForWord(word);
    },
    [openExplainForSentence, openLookupForWord, storage],
  );
  const handlePickedTextRef = useRef(handlePickedText);
  handlePickedTextRef.current = handlePickedText;

  // Per-paragraph Dịch tap (#221): translate exactly the tapped
  // paragraph through the rule-11 gated pipeline and render the
  // outcome right under it on the original page. A re-tap in the
  // same document serves the session cache without calling the
  // translator again; results landing after a navigation/unmount
  // (epoch bump) are dropped instead of painting on the new page.
  const translateParagraph = useCallback(
    async (raw: unknown): Promise<void> => {
      const action = parseParagraphAction(raw);
      if (action === null) return;
      if (translatingIndexesRef.current.has(action.index)) return;
      const probed = paragraphsRef.current[action.index];
      const sourceText =
        probed?.text === action.text ? probed.text : action.text;
      const showResult = async (
        state: ParagraphActionState,
        text: string,
      ): Promise<void> => {
        await evaluateArticleScript(
          buildParagraphTranslationResultScript({
            index: action.index,
            state,
            text,
          }),
        ).catch(() => undefined);
      };

      const cached = paragraphCache.get(action.index, sourceText);
      if (cached !== undefined) {
        await showResult('done', cached);
        return;
      }

      const epoch = sheetEpochRef.current;
      translatingIndexesRef.current.add(action.index);
      try {
        await showResult('loading', 'Đang dịch…');
        const outcome = await translateArticleParagraph({
          text: sourceText,
          settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
          storage,
          sessionId: articleTranslateSessionId,
        });
        if (epoch !== sheetEpochRef.current || !mountedRef.current) return;
        if (outcome.status === 'done') {
          paragraphCache.set(action.index, sourceText, outcome.text);
          await showResult('done', outcome.text);
        } else {
          await showResult(outcome.status, outcome.reason);
        }
      } finally {
        // Epoch-guard (#227 drive-by): a stale translate settling
        // after navigation must not clear the NEW page's in-flight
        // guard for the same index (pageLoaded/urlChanged already
        // cleared the set at the epoch bump).
        if (epoch === sheetEpochRef.current) {
          translatingIndexesRef.current.delete(action.index);
        }
      }
    },
    [articleTranslateSessionId, paragraphCache, storage],
  );
  const translateParagraphRef = useRef(translateParagraph);
  translateParagraphRef.current = translateParagraph;

  // Per-paragraph explain chip (#236 reader surface): the chip is
  // only injected while the host's load-time probe said AI is
  // configured, but settings may have changed since that load. Re-
  // probe (no network) at tap time; unconfigured means no sheet and
  // no key read beyond the probe. A tap belongs to the document that
  // rendered the chip, so a navigation during the probe drops it.
  const explainParagraph = useCallback(
    async (action: ParagraphAction): Promise<void> => {
      if (
        lookupOpenRef.current ||
        explainOpenRef.current ||
        btwSheetOpenRef.current
      ) {
        return;
      }
      if (!isSentenceLikeSelection(action.text)) return;
      const epoch = sheetEpochRef.current;
      let configured = false;
      try {
        const probe = await probeAiConfigured({
          storage,
          settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
        });
        configured = probe.configured;
      } catch {
        configured = false;
      }
      if (!configured) return;
      if (epoch !== sheetEpochRef.current || !mountedRef.current) return;
      if (lookupOpenRef.current || explainOpenRef.current) return;
      if (surfaceRef.current !== 'webview') return;
      await openExplainForSentence(action.text, false);
    },
    [openExplainForSentence, storage],
  );
  const explainParagraphRef = useRef(explainParagraph);
  explainParagraphRef.current = explainParagraph;

  // Per-paragraph loa tap (#223): speak exactly the text captured
  // at install (never a re-read of the mutated DOM). A speak that
  // arrives while a sheet is open is DROPPED: the WebView is hidden
  // behind the sheet, so no visible chip produced this tap — acting
  // on it would sound audio the learner cannot see or stop, and
  // would compete with the sheet's own speaker. Opening a sheet
  // stops current speech (above), so nothing legitimately sounding
  // is disturbed by the drop.
  const speakParagraph = useCallback(
    async (action: ParagraphAction): Promise<void> => {
      if (
        lookupOpenRef.current ||
        explainOpenRef.current ||
        btwSheetOpenRef.current
      ) {
        return;
      }
      await paragraphSpeaker.toggle(action.index, action.text);
    },
    [paragraphSpeaker],
  );
  const speakParagraphRef = useRef(speakParagraph);
  speakParagraphRef.current = speakParagraph;

  // The only non-WebView state (#220): the native page could not be
  // shown at all (load failure / open failure / no host frame).
  // Close the native view so its surface cannot cover the React
  // error state, and offer the system browser as the last resort.
  const showFailed = useCallback((): void => {
    sheetEpochRef.current += 1;
    // #221: an epoch-dropped in-flight translate must not leave its
    // paragraph marked translating on the next page.
    translatingIndexesRef.current.clear();
    // #223: speech belongs to the old page too.
    paragraphSpeaker.stop();
    setLookupOpen(false);
    // #222: the explanation offer belongs to the old page too.
    setExplainOpen(false);
    setExplainSentence('');
    setExplainAllowLookup(true);
    setBtwSheetOpen(false);
    setBtwHintOpen(false);
    setSheetSnapshot(null);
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
      // No-network key-presence probe: only a configured provider
      // gets the per-paragraph explain chip (a visible dead button
      // otherwise). It reads storage, never the catalog/network.
      let explain = false;
      try {
        const probe = await probeAiConfigured({
          storage,
          settings: settingsRef.current ?? DEFAULT_LOOKUP_SETTINGS,
        });
        explain = probe.configured;
      } catch {
        explain = false;
      }
      await evaluateArticleScript(buildParagraphActionsScript({ explain }));
      // Cosmetic-only ad hiding (#227) rides last so a sheet
      // failure can never block tap/probe/Dịch above; the sheet
      // itself is idempotent per page load.
      await evaluateArticleScript(buildCosmeticAdHideScript());
    }
  }, [storage]);

  // Native handoff: listeners + open on mount, close on unmount.
  useEffect(() => {
    mountedRef.current = true;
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
        // #222: the picked text arrives over the same wordTap
        // channel as #220; the host alone routes sentence-like
        // picks to the explanation offer (it owns the AI probe).
        void handlePickedTextRef.current(word);
      }),
    );
    track(
      addArticleBrowserListener('pageLoaded', ({ url: loadedUrl, title }) => {
        // Stale per-page state dies with the old page: a failed
        // probe on this load must not leave the previous page's
        // paragraphs for #221 to consume, and any snapshot behind
        // an open sheet no longer matches the page.
        sheetEpochRef.current += 1;
        paragraphsRef.current = [];
        // #223: a new document stops paragraph speech (and
        // invalidates any in-flight voice request via the speaker's
        // generation guard).
        paragraphSpeaker.stop();
        // #221: a new document discards the reading-session cache.
        paragraphCache.clear();
        // #221: epoch-dropped in-flight translates die with the old
        // page — never leave a paragraph stuck translating.
        translatingIndexesRef.current.clear();
        // #222: an explanation offer/in-flight answer belongs to
        // the old document; closing here unmounts the sheet, whose
        // cleanup aborts the request and drops the late result.
        // S1: closing the sheet must also re-show the native
        // WebView it hid, or the new page stays INVISIBLE with no
        // sheet over it. LookupSheet keeps owning the hidden view
        // when it is the open sheet, so re-show only for explain.
        if (
          (explainOpenRef.current || btwSheetOpenRef.current) &&
          !lookupOpenRef.current
        ) {
          void showArticleAfterSheet();
        }
        setExplainOpen(false);
        setExplainSentence('');
        setExplainAllowLookup(true);
        setBtwSheetOpen(false);
        setSheetSnapshot(null);
        setWebReady(true);
        const effectiveUrl =
          loadedUrl.length > 0 ? loadedUrl : currentUrlRef.current;
        if (loadedUrl.length > 0) {
          currentUrlRef.current = loadedUrl;
          setCurrentUrl(loadedUrl);
        }
        if (title.length > 0) setPageTitle(title);
        // #224: a successful load is the recording point — the final
        // URL + document title from this event (never `urlChanged`,
        // which fires before the new page has actually loaded).
        // Exclusions (Google results, preset homepages) and any
        // storage failure are handled inside `recordReadingHistory`.
        const area = historyAreaRef.current;
        if (area !== undefined) {
          historyChainRef.current = historyChainRef.current
            .then(async () => {
              await recordReadingHistory(area, {
                url: effectiveUrl,
                title,
                now: Date.now(),
              });
            })
            .catch(() => undefined);
        }
        void injectScripts(effectiveUrl).catch(() => {
          // Injection failure keeps the original page as-is (#220):
          // tap/selection lookup may be limited on this page, but
          // the reading surface never switches.
        });
      }),
    );
    track(
      addArticleBrowserListener('urlChanged', ({ url: changedUrl, title }) => {
        sheetEpochRef.current += 1;
        // #221: same epoch-drop guard as pageLoaded above.
        translatingIndexesRef.current.clear();
        // #223: same speech stop as pageLoaded above.
        paragraphSpeaker.stop();
        // #222: same old-document close as pageLoaded above,
        // including the S1 re-show of the hidden WebView.
        if (
          (explainOpenRef.current || btwSheetOpenRef.current) &&
          !lookupOpenRef.current
        ) {
          void showArticleAfterSheet();
        }
        setExplainOpen(false);
        setExplainSentence('');
        setExplainAllowLookup(true);
        setBtwSheetOpen(false);
        setSheetSnapshot(null);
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
      addArticleBrowserListener('paragraphAction', (payload) => {
        // #223/#236: the loa/explain chips share this channel with
        // Dịch (#221); the sanitizer decides which lane a payload
        // belongs to.
        const parsed = parseParagraphAction(payload);
        if (parsed?.action === 'speak') {
          void speakParagraphRef.current(parsed);
        } else if (parsed?.action === 'explain') {
          void explainParagraphRef.current(parsed);
        } else {
          void translateParagraphRef.current(payload);
        }
      }),
    );
    track(
      addArticleBrowserListener('paragraphs', (payload) => {
        // Probe result validates #221 Dịch index↔text mapping; it
        // never changes the surface (#220).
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
      sheetEpochRef.current += 1;
      // #223: leaving the article stops speech and releases the
      // device end listener.
      paragraphSpeaker.dispose();
      mountedRef.current = false;
      setSheetSnapshot(null);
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

  // Android hardware back: open sheets register themselves on the back
  // stack, so the WebView history layer is next, and AppShell's route
  // fallback returns to the reader once WebView history is exhausted.
  useBackDismiss(surface === 'webview' && canGoBack, () => {
    void goBackArticleBrowser()
      .then((result) => setCanGoBack(result.canGoBack))
      .catch(() => undefined);
  });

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

  const pageToolsReady =
    surface === 'webview' && webReady && settings !== null;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col text-foreground"
      // Bottom clearance leaves room for the floating tab bar outside the
      // native article frame (which sits above React DOM and would cover
      // the tabs otherwise); inside Focus it shrinks to the safe inset.
      style={{ paddingBottom: 'var(--tab-bar-clearance, 0px)' }}
    >
      {chromeHidden ? (
        <button
          aria-label="Hiện điều khiển ở mép trên"
          className="h-5 w-full shrink-0 bg-transparent"
          data-focus-edge="top"
          onClick={onRevealFocus}
          type="button"
        />
      ) : (
        <header className="flex items-center gap-3 px-2 pt-2 pb-2" ref={headerRef}>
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
          {pageToolsReady && settings !== null && settings.lookupEnabled ? (
            <Button
              aria-label="Tra từ"
              className="size-11 shrink-0"
              onClick={() => void openLookupManual()}
              ref={lookupTriggerRef}
              size="icon"
              type="button"
              variant="outline"
            >
              <Search aria-hidden="true" className="size-5" />
            </Button>
          ) : null}
          {pageToolsReady && settings !== null && settings.aiBtwEnabled ? (
            <Button
              aria-label={
                btwAvailable
                  ? 'Hỏi AI nhanh (/btw)'
                  : 'Hỏi AI nhanh (/btw) chưa sẵn sàng'
              }
              aria-disabled={!btwAvailable}
              className="size-11 shrink-0"
              onClick={(event) => {
                if (!btwAvailable) {
                  setBtwHintOpen(true);
                  return;
                }
                btwTriggerRef.current = event.currentTarget;
                void openBtwChat('', event.currentTarget);
              }}
              ref={btwTriggerRef}
              size="icon"
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" className="size-5" />
            </Button>
          ) : null}
          <button
            aria-label="Mở bằng trình duyệt hệ thống"
            className="btn-press grid min-h-11 min-w-11 shrink-0 place-items-center rounded-md"
            onClick={openSystemBrowser}
            type="button"
          >
            <ExternalLink aria-hidden="true" className="size-5" />
          </button>
          <Button
            aria-label={focus ? 'Thoát tập trung' : 'Chế độ tập trung'}
            aria-pressed={focus}
            className="size-11 shrink-0"
            onClick={() => onFocusChange?.(!focus)}
            size="icon"
            type="button"
            variant={focus ? 'default' : 'outline'}
          >
            <Focus aria-hidden="true" className="size-5" />
          </Button>
        </header>
      )}

      {!chromeHidden && btwHintOpen && settings !== null ? (
        <div
          className="mx-2 mb-2 flex shrink-0 items-center gap-2 rounded-lg border-2 border-foreground/30 bg-muted/60 px-2.5 py-1.5"
          role="status"
        >
          <p className="min-w-0 flex-1 text-xs leading-snug font-bold text-muted-foreground">
            {btwLockedHint}
          </p>
          <Button
            aria-label="Đóng gợi ý /btw"
            className="size-11 shrink-0"
            onClick={() => setBtwHintOpen(false)}
            size="icon"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      ) : null}

      {surface === 'webview' ? (
        <div className="relative min-h-0 flex-1 bg-background" ref={containerRef}>
          {sheetSnapshot !== null ? (
            <img
              alt=""
              aria-hidden="true"
              className="article-snapshot-in absolute inset-0 h-full w-full object-cover"
              data-article-snapshot=""
              src={sheetSnapshot}
            />
          ) : null}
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

      {chromeHidden ? (
        <button
          aria-label="Hiện điều khiển ở mép dưới"
          className="h-5 w-full shrink-0 bg-transparent"
          data-focus-edge="bottom"
          onClick={onRevealFocus}
          type="button"
        />
      ) : null}

      {explainOpen ? (
        <ArticleExplainSheet
          onClose={() => void closeExplainSheet()}
          onExplain={requestSentenceExplanation}
          onLookup={explainAllowLookup ? lookupFromExplain : undefined}
          sentence={explainSentence}
          storage={storage}
          triggerRef={headerRef}
          ttsSettings={settings ?? DEFAULT_LOOKUP_SETTINGS}
        />
      ) : null}

      {lookupOpen && settings !== null ? (
        <LookupSheet
          initialText={lookupWord}
          lookup={lookupFn}
          onBtwCommand={
            btwAvailable
              ? (question) => {
                  setLookupOpen(false);
                  if (lookupTriggerRef.current !== null) {
                    btwTriggerRef.current = lookupTriggerRef.current;
                  }
                  btw.openWith(question);
                  setBtwSheetOpen(true);
                }
              : null
          }
          onClose={() => void closeLookupSheet()}
          storage={storage}
          triggerRef={headerRef}
          ttsSettings={{
            aiTtsEnabled: settings.aiTtsEnabled,
            aiTtsVoice: settings.aiTtsVoice,
            aiTtsModel: settings.aiTtsModel,
            kittenTtsVoice: settings.kittenTtsVoice,
          }}
        />
      ) : null}

      {btwSheetOpen && settings !== null ? (
        <BtwSheet
          canRiff={false}
          canVideo={false}
          conversation={btw.conversation}
          description="Hỏi nhanh, không kèm video. Chat chỉ nằm trong phiên app."
          emptyHint="Hỏi bất cứ điều gì về tiếng Anh hoặc câu hỏi nhanh. Chat chỉ nằm trong phiên app."
          onClose={() => void closeBtwSheet()}
          onContextChange={() => {
            // Quick chat never attaches video context.
          }}
          onDraftChange={btw.setDraft}
          onNewChat={btw.newChat}
          onSend={btw.send}
          onStop={btw.stop}
          placeholder="Hỏi nhanh…"
          providerLabel={btwProviderLabel}
          showContext={false}
          triggerRef={btwTriggerRef}
          voice={btwVoice}
        />
      ) : null}
    </div>
  );
}
