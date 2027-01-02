/**
 * Player — Xem (#164) + Nghe chép (#165) + Luyện (#172): sticky 16:9
 * video, mode row (Xem / Luyện / Nghe chép, extension order). Watch shows
 * the transcript with highlight, tap-to-seek and auto-scroll plus the
 * in-video subtitle overlay (owner request 2026-12-15: current sentence
 * EN + VI when translation is on, styled by Settings → Hiển thị → Phụ đề; Xem only,
 * hidden in Nghe chép/Luyện, suspected ads, before the first/after the last sentence, or when turned off);
 * dictation shows the DictationCard (answer hidden until
 * check/reveal); Luyện shows the one-sentence DrillCard (sample → record
 * → Máy nghe → Kiểm tra) — all over one-pass loop playback. On a video
 * without captions Luyện instead offers the session-only Manual A/B
 * panel (#175); its range feeds the same DrillCard with no target text,
 * so Kiểm tra stays disabled and never commits a game check. A
 * transcript selection (or the header Tra từ button) opens the lookup
 * sheet (#183); the concealed Nghe chép queue never renders text, so
 * a selection there cannot leak an answer. `/btw` chat (#184) opens
 * from the header Hỏi AI button (hidden in Nghe chép, like the
 * extension) or `/btw …` typed in the lookup sheet; context locks
 * after the first answer and nothing persists. Mẫu câu (#261) lists the
 * AI lesson of the video where the transcript is: Nghe is one pass over
 * the same loop playback, Luyện nói opens Luyện on that sentence.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  ArrowLeft,
  Focus,
  Languages,
  ListChecks,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';

import { ModeToggle } from '@riff/components/ModeToggle';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { createAiSessionId } from '@riff/lib/ai';
import {
  expandWordAt,
  normalizeLookupText,
  wordAtPointInText,
  type LookupResult,
} from '@riff/lib/lookup';
import {
  dictationCheckedIds,
  dictationRevealedIds,
  dictationSkippedIds,
  dictationWordCount,
  type DictationRate,
  type DictationResult,
} from '@riff/lib/dictation';
import { lessonPlaceNow, type LessonSaid } from '@riff/lib/lesson';
import type { PracticeMode } from '@riff/lib/modes';
import {
  PAUSE_POLL_MS,
  PAUSE_WAIT_TIMEOUT_MS,
  type Take,
} from '@riff/lib/recorder';
import type {
  Progress as StoredProgress,
  RiffStorage,
} from '@riff/lib/storage';

import { useBackDismiss } from '@/app/use-back';
import {
  BattleCardDialog,
  BattlePageDialog,
} from '@riff/components/game/BattleDialogs';
import {
  dictationGameBattlePage,
  dictationGameBattleView,
} from '@riff/components/game/battle-view';
import {
  bossPageOpensNow,
  rewardSentenceKey,
  useAfterStrike,
  useSentenceReward,
} from '@riff/components/game/use-beat';
import { onAppBackground } from '@/platform/app-lifecycle';
import type { Segment } from '@riff/lib/messages';
import type { PlayerAdapter } from '@/platform/player';
import { setSystemBarsHidden } from '@/platform/system-bars';
import { ArticleExplainSheet } from '@/screens/ArticleExplainSheet';
import { DictationCard } from '@/screens/DictationCard';
import { DictationSummary } from '@/screens/DictationSummary';
import { DrillCard } from '@/screens/DrillCard';
import { PracticePanel } from '@/screens/PracticePanel';
import { VideoBar } from '@/screens/VideoBar';
import { VideoSheet } from '@/screens/VideoSheet';
import { DictationGamePortrait } from '@/game/DictationGamePortrait';
import { dictationGamePortraitKeyForEntityId } from '@/game/art';
import { useHeldUntilTapEnds } from '@/state/use-held-until-tap-ends';
import { DEFAULT_TRANSCRIPT_STYLE } from '@riff/lib/transcript-style';
import { nearestPlaybackRate, PLAYBACK_RATES } from '@riff/lib/playback-rate';
import { InVideoSubtitle } from '@/screens/InVideoSubtitle';
import { BelowVideoSubtitle } from '@/screens/BelowVideoSubtitle';
import { BtwLockedHintBanner } from '@/screens/BtwLockedHintBanner';
import { BtwSheet } from '@/screens/BtwSheet';
import { UpNextCard } from '@/screens/UpNextCard';
import { LookupSheet } from '@/screens/LookupSheet';
import { LessonPanel } from '@/screens/LessonPanel';
import { ManualAbPanel } from '@/screens/ManualAbPanel';
import { SentenceList } from '@/screens/SentenceList';
import { SleepButton, SleepSheet } from '@/screens/SleepSheet';
import { TranslationSheet } from '@/screens/TranslationSheet';
import { XemTranscript } from '@/screens/XemTranscript';
import { QuizSheet } from '@/screens/QuizSheet';
import { quizContextSentences } from '@riff/lib/quiz';
import { askQuiz } from '@/state/quiz';
import { shouldKeepVideoPlayingInBackground } from '@/state/background-audio';
import {
  buildDrillCheckResult,
  drillCheckGate,
} from '@/state/drill-check';
import {
  rereadCaptions,
  saveVideoDuration,
} from '@/state/library';
import { appendSegmentAttempt } from '@/state/progress-attempts';
import { armSheetScrimClickSwallow } from '@/state/tap-click-swallow';
import {
  CANCEL_SETTLE_MS,
  isCancelledTap,
  TAP_MAX_MOVE_PX,
} from '@/state/tap-gesture';
import {
  useDictationSession,
  type DictationCheckedEvent,
} from '@/state/use-dictation';
import type { DictationGameView } from '@/state/use-dictation-game';
import { useDictationPlayer } from '@/state/use-dictation-player';
import { COUNTDOWN_MS, useAutoNext } from '@/state/use-auto-next';
import { useBackgroundAudio } from '@/state/use-background-audio';
import { useBackgroundPlace } from '@/state/use-background-place';
import { useLesson } from '@/state/use-lesson';
import { useLiveTranscript } from '@/state/use-live-transcript';
import { useTinyasrModel } from '@/state/use-tinyasr-model';
import { useLuyenSession } from '@/state/use-luyen';
import { useQueued } from '@/state/play-queue';
import { mobileStorageArea } from '@/platform/storage';
import { readPlaylists } from '@/state/playlist-recents';
import { videoBarOf } from '@/state/step-video';
import { SLEPT_COPY, useSleepStop } from '@/state/use-sleep-stop';
import { useStepVideo } from '@/state/use-step-video';
import { useManualAbSession } from '@/state/use-manual-ab';
import { usePlayerMount, type PlayerState } from '@/state/use-player';
import { useRecorder } from '@/state/use-recorder';
import {
  createMobileLookup,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import { probeAiConfigured } from '@/state/ai-config';
import {
  explainArticleSentence,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  resolveSelectionRoute,
} from '@/state/article-explain';
import { useBtwChat } from '@/state/use-btw-chat';
import { useBtwVoice } from '@/state/use-btw-voice';
import { btwLockedHintText, useBtwProbe } from '@/state/use-quick-btw';
import { viStatusCopy } from '@/state/translation-view';
import { useViTranslation } from '@/state/use-vi-translation';
import { resolveSubtitleOverlay } from '@/state/subtitle-overlay';
import { useWatchPlayer } from '@/state/use-watch';
import { useWatchPosition } from '@/state/use-watch-position';
import type { CaptionGap } from '@/state/watch-only';
import {
  dictationPreferredSegmentId,
  fullscreenVideoWidthCss,
  videoWidthCss,
  watchMainView,
  playerErrorNotice,
} from '@/state/watch';
import { createAutoNextSession, type AutoNextSession } from '@/state/next-video';
import type { VideoSource } from '@/state/video-source';

/**
 * The practice card pinned above the sentence list. It stops short of the
 * floating tab bar (scrolling inside when taller) without padding for it, so
 * the list follows directly. `pb-2` leaves room for the card's shadow.
 */
const PINNED_CARD =
  'flex max-h-[calc(100%-var(--tab-bar-clearance))] shrink-0 flex-col overflow-y-auto px-4 pb-2';

/** The scrolling list under the pinned card. */
const LIST_UNDER_CARD =
  'min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-[calc(0.75rem+var(--tab-bar-clearance))]';

/** Why there are no sentences, as the learner reads it. */
const CAPTION_GAP_COPY: Record<CaptionGap, string> = {
  'no-captions': 'Video này không có phụ đề tiếng Anh.',
  blocked: 'YouTube chặn tải phụ đề của video này.',
  'empty-track': 'Phụ đề tải về bị trống.',
  'parse-failed': 'Không đọc được phụ đề của video này.',
  'fetch-failed': 'Chưa tải được phụ đề.',
};

type PlayerProps = {
  storage: RiffStorage;
  videoId: string;
  mode: PracticeMode;
  /** App-session game controller from AppShell (#174): shared counted set. */
  game: DictationGameView;
  /** Focus mode (AppShell-owned so the bottom nav can hide with it). */
  focus: boolean;
  /**
   * Focus hid the chrome; an edge tap sets this true and shows the header,
   * mode tabs and bottom nav again until Focus/mode/video changes.
   */
  focusRevealed?: boolean;
  onRevealFocus?: () => void;
  onFocusChange: (focus: boolean) => void;
  onBack: () => void;
  onModeChange: (mode: PracticeMode) => void;
  /** To the Mẫu câu group of Cài đặt. */
  onOpenSettings: () => void;
  /** The list the video was opened from, for **Tự chuyển video**. */
  source?: VideoSource;
  /** Played videos and list pages; the app shell keeps them for the session. */
  autoNext?: AutoNextSession;
  /** **Tự chuyển video** chose this one: show it in place of the last. */
  onAdvance?: (
    videoId: string,
    source?: VideoSource,
    /** Set when the learner chose it: the mode it is shown in. */
    mode?: PracticeMode,
  ) => void;
  /** A line under the header about where the video came from. */
  notice?: (slot: NoticeSlot) => ReactNode;
};

export type NoticeSlot = {
  /** The layout may not move now: typing, or a take records. */
  hold: boolean;
  /** Focus the video's title, for a line that removes itself. */
  refocus: () => void;
};

function FullscreenToggleButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className="btn-press flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-primary-foreground bg-primary/80 text-primary-foreground shadow-lg active:bg-primary"
      onClick={onClick}
      type="button"
    >
      {icon}
    </button>
  );
}

export function PlayerScreen({
  storage,
  videoId,
  mode,
  game,
  focus,
  focusRevealed = false,
  onRevealFocus,
  onFocusChange,
  onBack,
  onModeChange,
  onOpenSettings,
  notice,
  source,
  autoNext: keptSession,
  onAdvance,
}: PlayerProps) {
  const [ownSession] = useState(createAutoNextSession);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const videoFrameRef = useRef<HTMLDivElement | null>(null);
  // Focus hides the chrome (header, mode tabs, bottom nav) until an edge
  // tap reveals it (owner 2027-01-02); the video keeps full width (never a
  // collapsed thumb, owner 2026-12-13). AppShell seeds the default per entry mode
  // (on in practice, off in Xem), so practice screens never flash the bars.
  const hideChrome = focus && !focusRevealed;
  const [retryNonce, setRetryNonce] = useState(0);
  // App-owned fullscreen stage (owner request 2026-12-15): keeps the
  // in-video subtitle overlay visible while the video fills the viewport.
  const [fullscreen, setFullscreen] = useState(false);
  // Maximize/minimize affordance overlay: shown briefly on entering the
  // video, entering/exiting fullscreen and each tap inside the YouTube
  // iframe (detected via window blur, then refocusing the parent so the
  // next tap fires blur again — cross-origin frames do not forward clicks),
  // auto-hidden after 1.5s. The fullscreen exit button uses the same rule,
  // plus an always-visible fallback if the WebView refuses the refocus.
  const [fullscreenToggleVisible, setFullscreenToggleVisible] = useState(false);
  const [fullscreenExitFallback, setFullscreenExitFallback] = useState(false);
  const fullscreenToggleTimerRef = useRef<number | null>(null);
  const fullscreenFocusTimerRef = useRef<number | null>(null);
  const fullscreenExitCheckTimerRef = useRef<number | null>(null);
  const clearFullscreenFocusTimers = useCallback(() => {
    if (fullscreenFocusTimerRef.current !== null) {
      window.clearTimeout(fullscreenFocusTimerRef.current);
      fullscreenFocusTimerRef.current = null;
    }
    if (fullscreenExitCheckTimerRef.current !== null) {
      window.clearTimeout(fullscreenExitCheckTimerRef.current);
      fullscreenExitCheckTimerRef.current = null;
    }
  }, []);
  const revealFullscreenToggle = useCallback(() => {
    setFullscreenToggleVisible(true);
    if (fullscreenToggleTimerRef.current !== null) {
      window.clearTimeout(fullscreenToggleTimerRef.current);
    }
    fullscreenToggleTimerRef.current = window.setTimeout(() => {
      fullscreenToggleTimerRef.current = null;
      setFullscreenToggleVisible(false);
    }, 1500);
  }, []);

  // Shared progress for the Luyện sentence-list status chips and the
  // "Đã luyện" strip (attempts written by past practice; read-only here).
  const [storedProgress, setStoredProgress] =
    useState<StoredProgress | null>(null);
  // Distinguishes "no progress record" (loaded, null) from "load failed /
  // not yet loaded" — the Luyện strip hides instead of showing a false 0.
  const [progressLoaded, setProgressLoaded] = useState(false);

  // Autoplay is decided by the mode the video was OPENED in: opened
  // into Xem it starts playing on load; opened into a practice mode it
  // stays cued (the drill entry stop then has nothing to silence).
  const mountModeRef = useRef(mode);
  const player = usePlayerMount(storage, videoId, hostRef, retryNonce, {
    autoplay: mountModeRef.current === 'watch',
    watching: mode === 'watch',
  });

  // What the captions give before the player does (cold start).
  const opened =
    player.status === 'ready'
      ? player
      : player.status === 'loading'
        ? player.opened
        : undefined;
  const videoOpened = opened !== undefined;
  // **Tự chuyển video** changes `videoId` under this screen. The settings hold
  // over the gap while the next video loads.
  const readyRef = useRef<Extract<PlayerState, { status: 'ready' }> | null>(
    null,
  );
  if (player.status === 'ready') readyRef.current = player;
  const backgroundAudioOn = readyRef.current?.backgroundAudio ?? false;
  const [autoNextSet, setAutoNextSet] = useState<boolean | null>(null);
  const autoNextOn = autoNextSet ?? readyRef.current?.autoNext ?? false;
  const session = keptSession ?? ownSession;
  const queued = useQueued(session.queue);
  // A video on screen is not to come next as well.
  useEffect(() => {
    session.queue.remove(videoId);
  }, [session, videoId]);
  const firstVideoRef = useRef(videoId);
  useEffect(
    () => () => {
      setStoredProgress(null);
      setProgressLoaded(false);
    },
    [videoId],
  );

  useEffect(() => {
    if (!videoOpened) return;
    let cancelled = false;
    void storage
      .getProgress(videoId)
      .then((progress) => {
        if (!cancelled) {
          setStoredProgress(progress);
          setProgressLoaded(true);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [storage, videoId, videoOpened]);

  /** A retry's newer reason for there being no sentences. */
  const [rereadGap, setRereadGap] = useState<CaptionGap | null>(null);
  /** Read only where there are no sentences. */
  const captionGap: CaptionGap =
    rereadGap ?? opened?.captionGap ?? 'no-captions';
  /** A request that failed, not a video without captions. */
  const captionsFailed = captionGap !== 'no-captions';

  const watching = mode === 'watch';
  const {
    segments,
    playing,
    paused,
    activeIndex,
    spokenIndex,
    adSuspected,
    videoSeen,
    starting,
    slow: watchSlow,
    play: playWatch,
    cancelPlay,
    halt: haltWatch,
    holdEntry,
    releaseHalt,
    seekToSegment,
  } = useWatchPlayer(storage, videoId, player, watching);

  const adapter = player.status === 'ready' ? player.adapter : null;
  // Opened into Xem the player autoplays; the learner may have switched to a
  // practice mode before it arrived, where nothing plays unasked.
  const watchingAtArrivalRef = useRef(watching);
  watchingAtArrivalRef.current = watching;
  useEffect(() => {
    const stayedCued =
      mountModeRef.current !== 'watch' && videoId === firstVideoRef.current;
    if (stayedCued || watchingAtArrivalRef.current) return;
    adapter?.pause();
  }, [adapter]);
  // A change of video stays in fullscreen.
  const fullscreenStage =
    fullscreen && (player.status === 'ready' || player.status === 'loading');
  const dictationMode = mode === 'dictation';
  const luyenMode = mode === 'practice';
  const phrasesMode = mode === 'phrases';
  const saveDuration = useCallback(
    (durationMs: number) => {
      void saveVideoDuration(storage, videoId, durationMs).catch(
        () => undefined,
      );
    },
    [storage, videoId],
  );
  const segmentPlayer = useDictationPlayer(
    adapter,
    dictationMode || luyenMode || phrasesMode,
    opened?.video.durationMs ?? 0,
    saveDuration,
    // Its own first sound is not the one halted.
    releaseHalt,
  );
  // A video that cannot play here: the captions reply may already know it
  // cannot be embedded; otherwise the player says so (§8.2).
  const [playerError, setPlayerError] = useState<{
    adapter: PlayerAdapter;
    code: number;
  } | null>(null);
  useEffect(
    () => adapter?.onError((code) => setPlayerError({ adapter, code })),
    [adapter],
  );
  const errorNotice =
    opened?.video.playableInEmbed === false
      ? playerErrorNotice(101)
      : playerError !== null && playerError.adapter === adapter
        ? playerErrorNotice(playerError.code)
        : null;
  /** Nothing that needs the video's sound may pretend to work. */
  const soundBlocked = errorNotice !== null;
  const retryPlayer = () => {
    setPlayerError(null);
    setRereadGap(null);
    setRetryNonce((n) => n + 1);
  };
  // One captions re-read at a time; leaving the video drops it.
  const [rereading, setRereading] = useState(false);
  const rereadLeaveRef = useRef<AbortController | null>(null);
  /** Captions came: the player is to be mounted anew (see below). */
  const [captionsArrived, setCaptionsArrived] = useState(false);
  useEffect(
    () => () => {
      rereadLeaveRef.current?.abort();
      setRereading(false);
      setRereadGap(null);
      setCaptionsArrived(false);
    },
    [videoId],
  );
  const reread = (run: (signal: AbortSignal) => Promise<void>) => {
    const request = new AbortController();
    rereadLeaveRef.current = request;
    setRereading(true);
    void run(request.signal)
      .catch(() => undefined)
      .finally(() => {
        if (!request.signal.aborted) setRereading(false);
      });
  };
  const cancelReread = () => {
    rereadLeaveRef.current?.abort();
    setRereading(false);
  };
  /** Ask for captions that failed. Only their arrival opens the video again. */
  const retryCaptions = () =>
    reread(async (signal) => {
      // Captions that now load take over at the place saved here.
      await flushWatchPosition();
      const gap = await rereadCaptions(storage, videoId, signal);
      if (signal.aborted) return;
      if (gap === null) setCaptionsArrived(true);
      else setRereadGap(gap);
    });
  // The owner may have allowed embedding since the record was saved: read
  // the captions reply again, then mount the player anew.
  const rereadAndRetry = () =>
    reread(async (signal) => {
      await rereadCaptions(storage, videoId, signal).catch(() => undefined);
      if (!signal.aborted) retryPlayer();
    });
  // Set below, where the sheets and the bar are; read when a video ends.
  const sheetOpenRef = useRef(false);
  const takeEndRef = useRef<() => boolean>(() => false);
  const steppingRef = useRef<() => boolean>(() => false);
  /** A step of the bar or its sheet is still loading. */
  const [stepping, setStepping] = useState(false);
  const autoNext = useAutoNext({
    session,
    storage,
    adapter,
    videoId: opened?.video.videoId ?? videoId,
    source,
    durationMs: opened?.video.durationMs ?? 0,
    enabled: watching && onAdvance !== undefined,
    listed: autoNextOn,
    backgroundAudio: backgroundAudioOn,
    blocked: () => sheetOpenRef.current || steppingRef.current(),
    stopsHere: () => takeEndRef.current(),
    halt: haltWatch,
    errorCode:
      playerError !== null && playerError.adapter === adapter
        ? playerError.code
        : null,
    onAdvance: (next, from) => onAdvance?.(next, from),
  });
  // Opt-in background audio (mobile spec §8.8): native session/service
  // lives only while Xem is playing with the setting on. The returned
  // check tells the background handler when a platform hidden-pause is
  // being undone so it must leave the video running.
  const { isResumingAfterHiddenPause, stayPaused } = useBackgroundAudio({
    adapter,
    title:
      opened?.video.title ?? readyRef.current?.video.title ?? 'RiffEcho',
    watching,
    enabled: backgroundAudioOn,
    holding: autoNext.holding || stepping,
    onStopRequested: () => {
      // The next video is still on its way: it is not to start either.
      // The queue stays as it is.
      if (autoNext.arriving) haltWatch();
      autoNext.callOff();
      steps.cancel();
      // Before the pause: the service is gone, the page may go to sleep.
      void flushBackgroundPlace();
    },
  });

  /** The video is read and has no sentences to work with. */
  const uncaptioned = videoOpened && segments.length === 0;
  // Without sentences there is no sentence to resume at: keep the minute.
  const flushWatchPosition = useWatchPosition({
    adapter,
    // The one the player holds: `videoId` can be a render ahead of it.
    videoId: opened?.video.videoId ?? videoId,
    durationMs: opened?.video.durationMs ?? 0,
    resumeMs: player.status === 'ready' ? player.resumePositionMs : 0,
    enabled: watching && uncaptioned,
  });
  // With sentences the Xem poll saves the place, but not in the background.
  const flushBackgroundPlace = useBackgroundPlace({
    storage,
    adapter,
    videoId: opened?.video.videoId ?? videoId,
    segments,
    durationMs: opened?.video.durationMs ?? 0,
    enabled: watching && backgroundAudioOn,
  });

  // Lookup sheet (#183): a transcript selection (long-press) inside a
  // `[data-lookup-scope]` region — Xem rows, Luyện list/card, the
  // Nghe chép card once its answer is shown; never the concealed
  // queue, whose rows render no text — or the header Tra từ button.
  // Results stay in the shared in-memory session cache only.
  const readyPlayer = player.status === 'ready' ? player : null;
  const lookupEnabled = readyPlayer?.lookupEnabled ?? true;
  /** #210 owner toggle: pause the video while a lookup result is open. */
  const pauseVideoOnLookup = readyPlayer?.pauseVideoOnLookup ?? true;
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInitialText, setLookupInitialText] = useState('');
  const lookupTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lastSelectionRef = useRef('');
  // Sentence explanation (#236): the #222 one-shot offer sheet,
  // opened from a settled sentence selection or the explicit
  // per-sentence buttons (mobile selection handles are poor UX in a
  // scrolling list). The sentence is pinned at open time.
  const [explainOpen, setExplainOpen] = useState(false);
  const [explainSentenceText, setExplainSentenceText] = useState('');
  const explainTriggerRef = useRef<HTMLButtonElement | null>(null);
  const explainProbeTokenRef = useRef(0);
  const explainSessionId = useMemo(() => createAiSessionId(), []);
  // #210 resume-on-close (owner 2026-12-13): remember whether *lookup*
  // paused a playing video; closing the sheet then resumes it. A video
  // the learner had already paused stays paused, and with the toggle
  // off lookup never pauses (or resumes) anything.
  const pausedByLookupRef = useRef(false);
  // Resume is deferred briefly: impatient re-taps on the word behind a
  // closing sheet reopen it within a few hundred ms, and an immediate
  // play→pause cycle made the YouTube player visibly stutter
  // (stop/start jitter). Reopening cancels the pending resume and the
  // video simply stays paused. Lookup and explain sheets count as one
  // surface here (#236) so swapping explain → lookup never resumes
  // between the two.
  const resumeTimerRef = useRef<number | null>(null);
  /** Anything that ends or replaces playback also drops the pending resume. */
  const cancelLookupResume = useCallback(() => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    pausedByLookupRef.current = false;
  }, []);
  const pauseVideoForLookup = useCallback(() => {
    if (adapter?.getState() === 1) {
      adapter.pause();
      pausedByLookupRef.current = true;
    }
  }, [adapter]);
  // Opens the explain offer for a pinned sentence (#236). Pauses
  // exactly like a lookup open when that toggle is on; the sheet
  // itself never sends anything until its Giải thích button.
  const openExplainForSentence = useCallback(
    (sentence: string, trigger: HTMLElement | null) => {
      if (trigger instanceof HTMLButtonElement) {
        explainTriggerRef.current = trigger;
      }
      if (pauseVideoOnLookup) pauseVideoForLookup();
      setExplainSentenceText(normalizeSentenceSelection(sentence));
      setExplainOpen(true);
    },
    [pauseVideoForLookup, pauseVideoOnLookup],
  );
  const closeExplainSheet = useCallback(() => {
    setExplainOpen(false);
    window.getSelection()?.removeAllRanges();
    lastSelectionRef.current = '';
  }, []);
  const prevSheetOpenRef = useRef(false);
  // Trailing-click guard for tap-opened lookup (tap-click-swallow),
  // held in a ref so the tap effect's re-runs (lookupOpen flips)
  // cannot disarm it before the compatibility click arrives; it is
  // released on unmount, after a scrim click, or on its own expiry.
  const trailingClickDisarmRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      trailingClickDisarmRef.current?.();
      trailingClickDisarmRef.current = null;
    },
    [],
  );
  useEffect(() => {
    const sheetOpen = lookupOpen || explainOpen;
    const wasOpen = prevSheetOpenRef.current;
    prevSheetOpenRef.current = sheetOpen;
    if (sheetOpen) {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      return;
    }
    if (wasOpen && pausedByLookupRef.current) {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (pausedByLookupRef.current) {
          pausedByLookupRef.current = false;
          // In a practice mode only a pass that is still running may
          // continue; resuming an ended one would play past the sentence.
          if (watching || segmentPlayer.isActive()) {
            void adapter?.play().catch(() => undefined);
          }
        }
      }, 350);
    }
  }, [adapter, explainOpen, lookupOpen, segmentPlayer.isActive, watching]);
  // Cleanup also runs when the adapter identity or the mode changes, so a
  // pending resume can never play through a stale adapter into a new video,
  // or into a mode the sheet was not opened in.
  // Clearing the timer must also drop the paused-by-lookup flag:
  // otherwise it leaks into a later lookup and resumes a video the
  // learner had paused themselves (#210 review).
  useEffect(
    () => () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
        pausedByLookupRef.current = false;
      }
    },
    [adapter, mode],
  );
  const lookupSessionId = useMemo(() => createAiSessionId(), []);
  const quizSessionId = useMemo(() => createAiSessionId(), []);
  const lookupSettings = useMemo<LookupSettingsSnapshot>(() => {
    const ready = readyPlayer;
    return ready !== null
      ? {
          translationEnabled: ready.translationEnabled,
          translationSource: ready.translationSource,
          preferAiOverOnDevice: ready.preferAiOverOnDevice,
          aiProvider: ready.aiProvider,
          aiModel: ready.aiModel,
          aiEffort: ready.aiEffort,
          aiManualBaseUrl: ready.aiManualBaseUrl,
          ...(ready.aiExplainLevel !== undefined
            ? { aiExplainLevel: ready.aiExplainLevel }
            : {}),
        }
      : {
          translationEnabled: false,
          translationSource: 'auto',
          preferAiOverOnDevice: false,
          aiProvider: 'gemini',
          aiModel: '',
          aiEffort: '',
          aiManualBaseUrl: '',
        };
    // Keyed on the primitive snapshot fields, not the state object.
  }, [
    readyPlayer?.aiEffort,
    readyPlayer?.aiManualBaseUrl,
    readyPlayer?.aiModel,
    readyPlayer?.aiProvider,
    readyPlayer?.aiExplainLevel,
    readyPlayer?.preferAiOverOnDevice,
    readyPlayer?.translationEnabled,
    readyPlayer?.translationSource,
  ]);
  const askQuizFor = useCallback(
    (sentences: string[]) =>
      askQuiz({
        sentences,
        settings: lookupSettings,
        storage,
        sessionId: quizSessionId,
      }),
    [lookupSettings, quizSessionId, storage],
  );
  const lookupFn = useCallback(
    (text: string, onDictionaryReady?: (partial: LookupResult) => void) =>
      createMobileLookup({
        storage,
        settings: lookupSettings,
        sessionId: lookupSessionId,
      })(text, onDictionaryReady),
    [lookupSessionId, lookupSettings, storage],
  );

  // One-shot explanation wired into the offer sheet (#236): the
  // transport re-probes/re-resolves config itself, so an
  // unconfigured provider makes zero network calls (the button and
  // the selection route only appear when configured anyway).
  const requestSentenceExplanation = useCallback(
    (signal?: AbortSignal, again = false) =>
      explainArticleSentence({
        text: explainSentenceText,
        settings: lookupSettings,
        storage,
        sessionId: explainSessionId,
        again,
        signal,
      }),
    [explainSentenceText, explainSessionId, lookupSettings, storage],
  );

  useEffect(() => {
    if (!lookupEnabled || readyPlayer === null || lookupOpen || explainOpen) return;
    let timer: number | undefined;
    const onSelectionChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const selection = window.getSelection();
        const rawText = selection?.toString() ?? '';
        const text = normalizeLookupText(rawText);
        if (text.length === 0) {
          lastSelectionRef.current = '';
          return;
        }
        const anchor = selection?.anchorNode ?? null;
        const anchorEl =
          anchor instanceof Element ? anchor : anchor?.parentElement;
        if (!anchorEl?.closest('[data-lookup-scope]')) return;
        if (anchorEl.closest('input, textarea')) return;
        if (text === lastSelectionRef.current) return;
        lastSelectionRef.current = text;
        // Keep the raw selection for the explain offer: the detector
        // only needs 2+ words, while `normalizeLookupText` strips the
        // punctuation the offer shows verbatim.
        if (!isSentenceLikeSelection(rawText)) {
          if (pauseVideoOnLookup) pauseVideoForLookup();
          setLookupInitialText(text);
          setLookupOpen(true);
          return;
        }
        // Sentence-like selection (#236): offer the explanation
        // sheet instead of lookup when AI is configured (the
        // no-network key probe, same gate as the reader). The
        // token + selection re-check drop the pick if the world
        // moved during the probe; unconfigured falls through to
        // the exact lookup open above.
        const token = ++explainProbeTokenRef.current;
        void (async () => {
          let aiConfigured = false;
          try {
            aiConfigured = (
              await probeAiConfigured({ storage, settings: lookupSettings })
            ).configured;
          } catch {
            aiConfigured = false;
          }
          if (token !== explainProbeTokenRef.current) return;
          const current = normalizeLookupText(
            window.getSelection()?.toString() ?? '',
          );
          if (current !== text) return;
          if (
            resolveSelectionRoute({ text: rawText, aiConfigured }) ===
            'explain'
          ) {
            openExplainForSentence(rawText, null);
          } else {
            if (pauseVideoOnLookup) pauseVideoForLookup();
            setLookupInitialText(text);
            setLookupOpen(true);
          }
        })();
      }, 300);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      explainProbeTokenRef.current += 1;
      document.removeEventListener('selectionchange', onSelectionChange);
      window.clearTimeout(timer);
    };
  }, [
    adapter,
    explainOpen,
    lookupEnabled,
    lookupOpen,
    lookupSettings,
    openExplainForSentence,
    pauseVideoForLookup,
    pauseVideoOnLookup,
    readyPlayer,
    storage,
  ]);

  // Tap/click a word (#210, mobile-only): a short tap on English
  // transcript text (`[data-lookup-text]` — never timestamps, VI gloss or
  // UI chrome) looks the word up right away, no long-press selection
  // needed; `pauseVideoOnLookup` decides whether the video stops while
  // the result is open. Drag selections still go through the
  // selectionchange flow above, and buttons (per-row Phát) keep their
  // own activation. Only a primary-button press that starts and ends on
  // lookup text without scrolling counts as a tap.
  useEffect(() => {
    if (readyPlayer === null || lookupOpen || explainOpen || !lookupEnabled) return;
    const pauseOnLookup = readyPlayer.pauseVideoOnLookup;
    // The word is resolved on pointerdown, against the layout the
    // learner aimed at. Resolving on pointerup measured the lift point
    // (up to TAP_MAX_MOVE_PX away, i.e. the neighbouring word) after
    // the smooth auto-scroll could already have moved the sentence —
    // the "lệch từ" report.
    type TapGesture = {
      x: number;
      y: number;
      at: number;
      pointerId: number;
      el: Element;
      word: string;
      lastX: number;
      lastY: number;
      /** Scroll offset of the list around the text at touch down. */
      scrollTop: number;
    };
    let gesture: TapGesture | null = null;
    let downCancelled = false;
    let cancelTimer: number | null = null;
    // The trailing-click guard itself lives in
    // trailingClickDisarmRef (component scope) so this effect's
    // re-runs cannot disarm it early — see tap-click-swallow.
    const clearCancelTimer = (): void => {
      if (cancelTimer === null) return;
      window.clearTimeout(cancelTimer);
      cancelTimer = null;
    };
    // The transcript (Xem) and the practice list scroll inside the
    // page; a pan moves whichever scroller owns the tapped text, so
    // the offset is read from the nearest scrolling ancestor.
    const scrollTopOf = (el: Element): number => {
      let node: Element | null = el.parentElement;
      while (node !== null) {
        const overflowY = window.getComputedStyle(node).overflowY;
        if (
          (overflowY === 'auto' || overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight
        ) {
          return node.scrollTop;
        }
        node = node.parentElement;
      }
      return document.scrollingElement?.scrollTop ?? 0;
    };
    const lookupTextElement = (target: EventTarget | null): Element | null =>
      target instanceof Element &&
      target.closest('button, a, input, textarea, select') === null
        ? target.closest('[data-lookup-text]')
        : null;
    // Mouse only: a right-click (or non-primary mouse button) must not
    // look up; touch/pen taps report button/isPrimary inconsistently
    // across WKWebView versions, so they are gated by target + movement.
    const isPrimaryPress = (event: PointerEvent): boolean =>
      event.pointerType !== 'mouse' || (event.isPrimary && event.button === 0);
    const onPointerDown = (event: PointerEvent) => {
      clearCancelTimer();
      downCancelled = false;
      gesture = null;
      if (!isPrimaryPress(event)) {
        downCancelled = true;
        return;
      }
      const el = lookupTextElement(event.target);
      if (el === null) return;
      gesture = {
        x: event.clientX,
        y: event.clientY,
        at: Date.now(),
        pointerId: event.pointerId,
        el,
        word: wordAtPoint(event.clientX, event.clientY, el),
        lastX: event.clientX,
        lastY: event.clientY,
        scrollTop: scrollTopOf(el),
      };
    };
    const trackMove = (clientX: number, clientY: number) => {
      if (gesture === null) return;
      gesture.lastX = clientX;
      gesture.lastY = clientY;
      if (Math.hypot(clientX - gesture.x, clientY - gesture.y) >= TAP_MAX_MOVE_PX) {
        downCancelled = true;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      trackMove(event.clientX, event.clientY);
    };
    const onTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (touch !== undefined) trackMove(touch.clientX, touch.clientY);
    };
    const wordFromCaret = (clientX: number, clientY: number): string => {
      const doc = document as Document & {
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      };
      let node: Node | null = null;
      let offset = 0;
      const range = doc.caretRangeFromPoint?.(clientX, clientY) ?? null;
      if (range !== null) {
        node = range.startContainer;
        offset = range.startOffset;
      } else if (typeof doc.caretPositionFromPoint === 'function') {
        const pos = doc.caretPositionFromPoint(clientX, clientY);
        node = pos?.offsetNode ?? null;
        offset = pos?.offset ?? 0;
      }
      if (node === null || node.nodeType !== 3) return '';
      const parentEl =
        node.parentElement ?? (node instanceof Element ? node : null);
      if (parentEl?.closest('[data-lookup-text]') == null) return '';
      return expandWordAt(node.textContent ?? '', offset);
    };
    // WKWebView caret APIs often return null or an edge caret for a
    // real finger tap; measuring each character's rect in the tapped
    // element is deterministic and needs no caret support.
    const wordByGeometry = (el: Element, clientX: number, clientY: number): string => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const rects: { left: number; right: number; top: number; bottom: number }[] =
        [];
      let text = '';
      let node: Node | null;
      while ((node = walker.nextNode()) !== null) {
        const nodeText = node.textContent ?? '';
        text += nodeText;
        for (let i = 0; i < nodeText.length; i += 1) {
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          rects.push({
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          });
        }
      }
      return wordAtPointInText(text, rects, clientX, clientY);
    };
    const wordAtPoint = (
      clientX: number,
      clientY: number,
      fallbackEl: Element | null,
    ): string =>
      wordFromCaret(clientX, clientY) ||
      (fallbackEl !== null ? wordByGeometry(fallbackEl, clientX, clientY) : '');
    const hasTextSelection = (): boolean => {
      const selection = window.getSelection();
      return (
        selection !== null &&
        !selection.isCollapsed &&
        selection.toString().trim() !== ''
      );
    };
    const openLookup = (word: string): void => {
      if (word === '') return;
      if (hasTextSelection()) return;
      if (pauseOnLookup) pauseVideoForLookup();
      lastSelectionRef.current = word;
      setLookupInitialText(word);
      trailingClickDisarmRef.current?.();
      trailingClickDisarmRef.current = armSheetScrimClickSwallow();
      setLookupOpen(true);
    };
    const onPointerUp = (event: PointerEvent) => {
      const start = gesture;
      const cancelled = downCancelled;
      gesture = null;
      downCancelled = false;
      if (!isPrimaryPress(event) || cancelled || start === null) return;
      if (
        Math.hypot(event.clientX - start.x, event.clientY - start.y) >=
        TAP_MAX_MOVE_PX
      ) {
        return;
      }
      // The lift point can drift onto the neighbouring word or the VI
      // gloss, so the down-point word wins; the lift point only fills
      // in when the touch itself missed the glyph.
      const word =
        start.word === ''
          ? wordAtPoint(event.clientX, event.clientY, start.el) ||
            wordByGeometry(start.el, start.x, start.y)
          : start.word;
      openLookup(word);
    };
    // Android cancels the pointer the moment a pan starts — usually
    // before any move event, and at the same ~8px slop a drifting tap
    // crosses — so the decision waits one beat and then requires that
    // the list did not actually scroll (isCancelledTap). A real scroll
    // moved it and opens nothing.
    const onCancel = (event: PointerEvent) => {
      const start = gesture;
      gesture = null;
      downCancelled = false;
      if (start === null || start.word === '') return;
      if (event.pointerId !== start.pointerId) return;
      if (!isPrimaryPress(event)) return;
      // The press length is the cancel moment, not the settle that
      // follows it: the 500ms cap is about long-press selection.
      const elapsedMs = Date.now() - start.at;
      clearCancelTimer();
      cancelTimer = window.setTimeout(() => {
        cancelTimer = null;
        if (
          !isCancelledTap({
            word: start.word,
            movePx: Math.hypot(start.lastX - start.x, start.lastY - start.y),
            elapsedMs,
            scrollDeltaPx: scrollTopOf(start.el) - start.scrollTop,
          })
        ) {
          return;
        }
        openLookup(start.word);
      }, CANCEL_SETTLE_MS);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointercancel', onCancel);
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('pointerup', onPointerUp);
    return () => {
      clearCancelTimer();
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('pointerup', onPointerUp);
    };
  }, [adapter, explainOpen, lookupEnabled, lookupOpen, pauseVideoForLookup, readyPlayer]);

  const openLookupManual = () => {
    const selectionText = normalizeLookupText(
      window.getSelection()?.toString() ?? '',
    );
    if (selectionText.length > 0) lastSelectionRef.current = selectionText;
    if (pauseVideoOnLookup) pauseVideoForLookup();
    setLookupInitialText(selectionText);
    setLookupOpen(true);
  };

  // Tây Du Ký game (#174): the AppShell controller owns one counted set
  // shared by Nghe chép Kiểm tra and Luyện Kiểm tra for the app session.
  // A check carries its sentence and mode into its reward: any other sentence
  // or mode drops it.
  const { mark: markChecked, shownOn: rewardShownOn } = useSentenceReward(
    game.reward,
  );
  const handleGameChecked = useCallback(
    (event: DictationCheckedEvent) => {
      markChecked();
      game.onChecked(
        event.videoId,
        event.segment.id,
        event.result,
        event.bypassAction,
        rewardSentenceKey(event.videoId, event.segment.id, 'dictation'),
      );
    },
    [game.onChecked, markChecked],
  );
  // Switching Xem → Nghe chép starts at the sentence being watched (§6.3);
  // the stored resume segment is only the fallback (see watch.ts helper).
  const lastWatchSegmentIdRef = useRef<string | null>(null);
  // Sentence ids are start times: another video's may match by chance.
  useEffect(
    () => () => {
      lastWatchSegmentIdRef.current = null;
    },
    [videoId],
  );
  useEffect(() => {
    if (!watching || activeIndex < 0) return;
    const segment = segments[activeIndex];
    if (segment) lastWatchSegmentIdRef.current = segment.id;
  }, [watching, activeIndex, segments]);
  const preferredSegmentId =
    opened !== undefined
      ? dictationPreferredSegmentId({
          segments,
          watchSegmentId: lastWatchSegmentIdRef.current,
          resumeSegmentId: segments[opened.resumeIndex]?.id ?? null,
        })
      : null;
  const dictation = useDictationSession(
    storage,
    videoId,
    segments,
    preferredSegmentId,
    dictationMode,
    { onChecked: handleGameChecked },
  );
  // Sentences heard at least once, for the Nghe câu / Phát lại step.
  const [playedIds, setPlayedIds] = useState<ReadonlySet<string>>(new Set());
  const markPlayed = (segmentId: string) => {
    setPlayedIds((previous) => new Set(previous).add(segmentId));
  };
  useEffect(() => setPlayedIds(new Set()), [videoId]);

  // Changing the dictation sentence ends any running one-pass playback,
  // unless the change came from that row's own Phát button (#210), which
  // already started the pass for the new sentence.
  const dictationSegmentId = dictation.segment?.id ?? null;
  const stopSegmentPlayer = segmentPlayer.stop;
  const stopDictationPlayback = useCallback(() => {
    cancelLookupResume();
    stopSegmentPlayer();
  }, [cancelLookupResume, stopSegmentPlayer]);
  const dictationRowPlayRef = useRef<string | null>(null);
  useEffect(() => {
    // Consume any pending row-play marker on every observation: a Phát
    // tap on the already-current row never changes the segment id, so a
    // marker left over from it must not suppress a later stop.
    if (dictationRowPlayRef.current !== null) {
      const suppress =
        dictationRowPlayRef.current === dictationSegmentId;
      dictationRowPlayRef.current = null;
      if (suppress) return;
    }
    stopDictationPlayback();
  }, [dictationSegmentId, stopDictationPlayback]);

  useEffect(() => {
    if (!soundBlocked) return;
    stopDictationPlayback();
    setFullscreen(false);
  }, [soundBlocked, stopDictationPlayback]);

  // Background (ticket #167): pause the video, end any dictation pass and
  // flush the dictation save before the OS suspends the WebView. The one
  // opt-in exception (mobile spec §8.8) is Xem with Settings.backgroundAudio
  // on while the player is playing/buffering — or while the hook is undoing
  // Android WebView's hidden-page `<video>` pause. The native plugin keeps
  // audio alive and this handler leaves the video running. Nothing
  // auto-resumes when the app returns to the foreground.
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const watchingRef = useRef(watching);
  const backgroundAudioEnabledRef = useRef(false);
  const changingVideoRef = useRef(false);
  useEffect(() => {
    adapterRef.current = adapter;
    watchingRef.current = watching;
    backgroundAudioEnabledRef.current = backgroundAudioOn;
    changingVideoRef.current = autoNext.holding || stepping;
  });
  const flushDictation = dictation.flush;
  useEffect(
    () =>
      onAppBackground(() => {
        const current = adapterRef.current;
        const keepPlaying = shouldKeepVideoPlayingInBackground({
          watching: watchingRef.current,
          backgroundAudioEnabled: backgroundAudioEnabledRef.current,
          playerState: current?.getState() ?? -1,
          hiddenResumePending: isResumingAfterHiddenPause(),
          changingVideo: changingVideoRef.current,
        });
        if (!keepPlaying) {
          current?.pause();
          stopDictationPlayback();
        }
        flushDictation();
      }),
    [
      flushDictation,
      isResumingAfterHiddenPause,
      stopDictationPlayback,
    ],
  );

  // Fullscreen locks the page scroll and yields Android back to exit the
  // stage before the app handles the route (same pattern as Article).
  useEffect(() => {
    if (!fullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [fullscreen]);
  // Hide Android's status + navigation/gesture bars (and iOS's status +
  // home indicator) while the app-owned fullscreen stage is active; show
  // them again on exit or unmount. The 16:9 frame and its `cqw` subtitle
  // adapt on rotation/window resize independently of bar hiding (the app
  // is already edge-to-edge, so bar visibility does not resize the viewport).
  useEffect(() => {
    if (!fullscreenStage) return;
    void setSystemBarsHidden(true);
    return () => {
      void setSystemBarsHidden(false);
    };
  }, [fullscreenStage]);
  // Android back leaves fullscreen before AppShell pops the Player route.
  useBackDismiss(fullscreen, () => setFullscreen(false));
  useEffect(() => {
    if (
      player.status !== 'ready' &&
      player.status !== 'loading' &&
      fullscreen
    ) {
      setFullscreen(false);
    }
  }, [fullscreen, player.status]);

  useEffect(
    () => () => {
      if (fullscreenToggleTimerRef.current !== null) {
        window.clearTimeout(fullscreenToggleTimerRef.current);
      }
      clearFullscreenFocusTimers();
    },
    [clearFullscreenFocusTimers],
  );
  useEffect(() => {
    if (!fullscreenStage) setFullscreenExitFallback(false);
  }, [fullscreenStage]);
  useEffect(() => {
    if (player.status !== 'ready') return;
    revealFullscreenToggle();
  }, [fullscreenStage, player.status, revealFullscreenToggle]);
  useEffect(() => {
    if (player.status !== 'ready') return;
    const handleWindowBlur = () => {
      if (document.visibilityState !== 'visible') return;
      const iframe = videoFrameRef.current?.querySelector('iframe');
      // Ignore app switches or other blurs; only reflect a tap that gave
      // focus to the YouTube iframe.
      if (!iframe || document.activeElement !== iframe) return;
      revealFullscreenToggle();
      clearFullscreenFocusTimers();
      // Return focus to the app so the next tap in the iframe can fire
      // window blur again. Deferred: focusing synchronously inside blur is
      // ignored while the iframe is taking focus.
      fullscreenFocusTimerRef.current = window.setTimeout(() => {
        fullscreenFocusTimerRef.current = null;
        try {
          window.focus();
        } catch {
          // Best-effort focus handoff; the timer still revealed the button.
        }
        if (!fullscreenStage) return;
        // WKWebView can ignore programmatic focus; if the parent never
        // regains focus, keep the exit affordance visible instead of
        // trapping the learner in fullscreen.
        fullscreenExitCheckTimerRef.current = window.setTimeout(() => {
          fullscreenExitCheckTimerRef.current = null;
          const currentIframe = videoFrameRef.current?.querySelector('iframe');
          if (
            fullscreenStage &&
            currentIframe &&
            document.activeElement === currentIframe
          ) {
            setFullscreenExitFallback(true);
          }
        }, 100);
      }, 0);
    };
    const handleWindowFocus = () => setFullscreenExitFallback(false);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      clearFullscreenFocusTimers();
    };
  }, [
    clearFullscreenFocusTimers,
    fullscreenStage,
    player.status,
    revealFullscreenToggle,
  ]);

  // Luyện (#172): cursor + recorder + Máy nghe. The video pauses before
  // capture (never speaker bleed); the transcript session rides the take.
  const luyen = useLuyenSession(
    storage,
    videoId,
    segments,
    preferredSegmentId,
    luyenMode,
  );

  // Manual A/B (#175): only on a caption-less video in Luyện. The session
  // draft is the practice range once training starts; it never persists.
  const manualAbAvailable = luyenMode && segments.length === 0;
  const manualAb = useManualAbSession(adapter, videoId, manualAbAvailable);
  const manualTraining = manualAbAvailable && manualAb.training;
  const effectiveSegment = manualTraining ? manualAb.segment : luyen.segment;
  const effectiveIndex = manualTraining ? 0 : luyen.currentIndex;
  const effectiveTotal = manualTraining ? 1 : segments.length;
  const sentenceName = rewardSentenceKey(
    videoId,
    dictationMode ? dictationSegmentId : effectiveSegment?.id,
    mode,
  );
  const shownReward = rewardShownOn(sentenceName);

  // VI translation (#181/#182): Xem, Luyện and Nghe chép. Nghe chép
  // exposes only a checked/revealed sentence to translation (active
  // sentence alone, no context, no upcoming prefetch); the hook clears
  // every row while the answer is unanswered so hidden sentences never
  // reach a provider or the concealed queue. The settings snapshot comes
  // with the mounted player record.
  const activeWatchSegment =
    watching && activeIndex >= 0 ? (segments[activeIndex] ?? null) : null;
  const dictationExposed =
    dictation.entry?.status === 'checked' ||
    dictation.entry?.status === 'revealed';
  const translationMode = watching
    ? 'watch'
    : dictationMode
      ? 'dictation'
      : 'practice';
  const translationSegmentId = watching
    ? (activeWatchSegment?.id ?? null)
    : dictationMode
      ? dictationExposed
        ? (dictation.segment?.id ?? null)
        : null
      : luyenMode && !manualTraining
        ? (effectiveSegment?.id ?? null)
        : null;
  const translationHookEnabled = watching
    ? !uncaptioned
    : luyenMode
      ? !uncaptioned &&
        !manualTraining &&
        segments.length > 0 &&
        effectiveSegment !== null
      : dictationMode &&
        dictationExposed &&
        !uncaptioned &&
        dictation.segment !== null;
  const vi = useViTranslation({
    storage,
    videoId,
    enSegments: segments,
    activeSegmentId: translationSegmentId,
    enabled: translationHookEnabled,
    mode: translationMode,
    settings:
      player.status === 'ready'
        ? {
            translationEnabled: player.translationEnabled,
            translationSource: player.translationSource,
            preferVietnameseCaptions: player.preferVietnameseCaptions,
            preferAiOverOnDevice: player.preferAiOverOnDevice,
            aiProvider: player.aiProvider,
            aiModel: player.aiModel,
            aiEffort: player.aiEffort,
            aiManualBaseUrl: player.aiManualBaseUrl,
          }
        : {
            translationEnabled: false,
            translationSource: 'auto',
            preferVietnameseCaptions: true,
            preferAiOverOnDevice: false,
            aiProvider: 'gemini',
            aiModel: '',
            aiEffort: '',
            aiManualBaseUrl: '',
          },
  });
  // A silent gap between sentences keeps the last one's translation bar;
  // the active row and both subtitles also hold that sentence until the next starts.
  const lastWatchRef = useRef<Segment | null>(null);
  if (!watching) lastWatchRef.current = null;
  else if (activeWatchSegment !== null) {
    lastWatchRef.current = activeWatchSegment;
  }
  const heldWatchSegment =
    lastWatchRef.current !== null && segments.includes(lastWatchRef.current)
      ? lastWatchRef.current
      : null;
  const heldViText =
    heldWatchSegment !== null
      ? (vi.bySegmentId.get(heldWatchSegment.id) ?? null)
      : null;
  const [translationSheetOpen, setTranslationSheetOpen] = useState(false);
  const [quizSheetOpen, setQuizSheetOpen] = useState(false);
  // The sheet behind the middle of the bar under the video (§6.3).
  const [videoSheetOpen, setVideoSheetOpen] = useState(false);
  const [sleepSheetOpen, setSleepSheetOpen] = useState(false);
  const sleepTriggerRef = useRef<HTMLElement | null>(null);
  const translationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const quizTriggerRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!watching) {
      setTranslationSheetOpen(false);
      setQuizSheetOpen(false);
    }
  }, [watching]);
  useEffect(() => {
    setQuizSheetOpen(false);
  }, [videoId]);
  const activeViText =
    activeWatchSegment !== null
      ? (vi.bySegmentId.get(activeWatchSegment.id) ?? null)
      : null;
  const luyenTranslation =
    luyenMode && !manualTraining && effectiveSegment !== null
      ? (vi.bySegmentId.get(effectiveSegment.id) ?? null)
      : null;
  const dictationTranslation =
    dictationMode && dictationExposed && dictation.segment !== null
      ? (vi.bySegmentId.get(dictation.segment.id) ?? null)
      : null;
  const dictationTranslating =
    dictationMode &&
    dictationExposed &&
    dictation.segment !== null &&
    vi.pending.has(dictation.segment.id);
  const translationCopy = viStatusCopy({
    phase: vi.phase,
    source: vi.source,
    translated: vi.translated,
    failureReason: vi.failureReason,
    aiFailureKind: vi.aiFailureKind,
    providerLabel: vi.providerLabel,
    cueMissing:
      vi.phase === 'ready' &&
      heldWatchSegment !== null &&
      heldViText === null,
  });

  const lesson = useLesson({
    storage,
    videoId,
    active: phrasesMode,
    video: opened?.video,
    segments,
    playing: segmentPlayer.playing,
    play: (sentence) => {
      if (soundBlocked || adapter === null) return false;
      cancelLookupResume();
      segmentPlayer.playSegment(sentence, luyen.rate);
      return true;
    },
    stop: stopDictationPlayback,
  });
  /** **Luyện nói**: that sentence in Luyện, silent and not recording. */
  const practisePhrase = (item: LessonSaid) => {
    const place = lessonPlaceNow(segments, item);
    const index = segments.findIndex(
      (segment) => segment.id === place?.segmentId,
    );
    if (index >= 0) luyen.select(index);
    onModeChange('practice');
  };

  // `/btw` chat (#184): the hook lives in the Player so closing the
  // sheet never aborts an answer; leaving the Player aborts it. The
  // entry hides in Nghe chép (extension parity — an answer there
  // could leak the hidden sentence) and while `aiBtwEnabled` is off
  // (owner 2026-12-13); enabled-but-unconfigured locks with a hint
  // (#182 probe: key presence only, no catalog fetch).
  const btwProbe = useBtwProbe(
    storage,
    readyPlayer === null ? null : lookupSettings,
  );
  const btwConfigured = btwProbe.configured;
  const btwProviderLabel = btwProbe.providerLabel;
  const btwAvailable =
    readyPlayer !== null &&
    !dictationMode &&
    readyPlayer.aiBtwEnabled &&
    btwConfigured;
  const [btwSheetOpen, setBtwSheetOpen] = useState(false);
  const [btwHintOpen, setBtwHintOpen] = useState(false);
  const btwTriggerRef = useRef<HTMLButtonElement | null>(null);
  // Between two sentences, "Câu này" is the one just spoken.
  const btwActiveSegment = watching
    ? (activeWatchSegment ?? segments[spokenIndex] ?? null)
    : luyenMode
      ? effectiveSegment
      : dictationMode
        ? dictation.segment
        : null;
  const btw = useBtwChat({
    videoId,
    storage,
    aiSettings: {
      aiProvider: lookupSettings.aiProvider,
      aiModel: lookupSettings.aiModel,
      aiEffort: lookupSettings.aiEffort,
      aiManualBaseUrl: lookupSettings.aiManualBaseUrl,
    },
    title: readyPlayer?.video.title ?? null,
    channel: readyPlayer?.video.channel ?? null,
    activeSegment: btwActiveSegment,
    segments: segments.length > 0 ? [...segments] : null,
    systemPrompt: readyPlayer?.aiBtwSystemPrompt ?? '',
  });
  const btwVoice = useBtwVoice(storage, {
    open: btwSheetOpen,
    draft: btw.conversation.draft,
    onDraftChange: btw.setDraft,
    disabled: btw.conversation.status === 'loading',
  });
  // A sheet over an ended video: the learner is busy, nothing changes under it.
  const sheetOpen =
    lookupOpen ||
    explainOpen ||
    translationSheetOpen ||
    quizSheetOpen ||
    btwSheetOpen ||
    videoSheetOpen ||
    sleepSheetOpen;
  const cancelAutoNext = autoNext.cancel;
  useEffect(() => {
    sheetOpenRef.current = sheetOpen;
    if (sheetOpen) cancelAutoNext();
  }, [cancelAutoNext, sheetOpen]);
  const btwLockedHint = btwLockedHintText(
    readyPlayer?.aiBtwEnabled ?? false,
    btwProviderLabel,
  );

  const live = useLiveTranscript(storage);
  const tinyasrModel = useTinyasrModel();
  const liveSupportedRef = useRef(false);
  useEffect(() => {
    liveSupportedRef.current = live.supported;
  });
  const liveStartedRef = useRef(false);
  const [luyenCheckResult, setLuyenCheckResult] =
    useState<DictationResult | null>(null);
  const recorder = useRecorder({
    // Auto-stop cap follows the sentence being practised, like the
    // extension (shared autoStopMs in lib/recorder).
    riffDurationMs: effectiveSegment
      ? effectiveSegment.endMs - effectiveSegment.startMs
      : 0,
    pauseBeforeRecord: async () => {
      stopDictationPlayback();
      const adapter = adapterRef.current;
      adapter?.pause();
      if (adapter === null) return;
      // A video still loading reads as not playing and can start after all.
      const state = adapter.getState();
      if (state === UNSTARTED || state === BUFFERING) haltWatch();
      // Extension parity: capture must not start until the video is
      // verifiably paused (speaker bleed, Hard rule 6); poll to the
      // shared 3s budget, then fail with the pause-timeout copy.
      const deadline = Date.now() + PAUSE_WAIT_TIMEOUT_MS;
      while (!adapter.isPaused() && Date.now() < deadline) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, PAUSE_POLL_MS);
        });
      }
      if (!adapter.isPaused()) {
        throw new Error('pause-timeout');
      }
    },
    watchPlayback: (heard) => {
      const adapter = adapterRef.current;
      const unwatch = adapter?.onStateChange((state) => {
        if (state !== PLAYING) return;
        adapter.pause();
        heard();
        liveStartedRef.current = false;
        void liveRef.current.resetSession();
      });
      return () => unwatch?.();
    },
    onRecordingStart: (stream) => {
      // A new take never carries the previous take's diff.
      setLuyenCheckResult(null);
      if (liveSupportedRef.current) {
        liveStartedRef.current = true;
        void live.startSession(stream);
      }
    },
    onRecordingStop: () => {
      if (liveStartedRef.current) {
        liveStartedRef.current = false;
        void live.stopSession();
      }
    },
  });
  const recorderRef = useRef(recorder);
  const liveRef = useRef(live);
  useEffect(() => {
    recorderRef.current = recorder;
    liveRef.current = live;
  });

  // Tây Du Ký battle panel (ticket H2). It folds to one row while the answer
  // field has focus or a take records, so the keyboard never hides them.
  const [fieldTyping, setFieldTyping] = useState(false);
  const takeRecording =
    luyenMode &&
    (recorder.stage === 'recording' || recorder.stage === 'requesting');
  const gameFolded = useHeldUntilTapEnds(fieldTyping || takeRecording);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const refocusTitle = useCallback(() => titleRef.current?.focus(), []);

  // Hẹn giờ tắt (§6.3). Its deadline calls off what would play next.
  const sleep = useSleepStop({
    timer: session.sleep,
    adapter,
    videoId,
    watching,
    segments,
    durationMs: opened?.video.durationMs ?? 0,
    adSuspected,
    onDeadline: () => {
      autoNext.callOff();
      steps.cancel();
      // A sheet that paused the video is not to play it again on closing.
      cancelLookupResume();
    },
    halt: haltWatch,
    holdEntry,
    nativeClock: backgroundAudioOn,
    stayPaused,
  });
  takeEndRef.current = sleep.takeEnd;
  /** Why Xem stopped, or why nothing followed. */
  const stopLine = sleep.slept ? SLEPT_COPY : autoNext.message;
  // The line under the video is out of sight in fullscreen: it is shown
  // over the video too, for a while.
  const [stageLine, setStageLine] = useState<string | null>(null);
  useEffect(() => {
    setStageLine(stopLine);
    if (stopLine === null) return;
    const timer = window.setTimeout(() => setStageLine(null), STAGE_LINE_MS);
    return () => window.clearTimeout(timer);
  }, [stopLine]);
  if (sleepSheetOpen && !watching) setSleepSheetOpen(false);

  // Over the setting read with the video.
  const setAutoNext = (on: boolean) => {
    setAutoNextSet(on);
    if (on) recheckOnShutRef.current = true;
    void storage
      .updateSettings({ autoNext: on })
      .catch(() => setAutoNextSet(!on));
  };
  // Nothing changes under a sheet, and this one only waits: shut without a
  // pick, a video that has ended moves on, unless it had been called off.
  const recheckOnShutRef = useRef(false);
  const openVideoSheet = () => {
    recheckOnShutRef.current = !autoNext.calledOff();
    setVideoSheetOpen(true);
  };
  const openSleepSheet = (trigger: HTMLElement) => {
    recheckOnShutRef.current = !autoNext.calledOff();
    sleepTriggerRef.current = trigger;
    setSleepSheetOpen(true);
  };
  const { recheckEnd } = autoNext;
  const waitingSheetOpen = videoSheetOpen || sleepSheetOpen;
  useEffect(() => {
    if (waitingSheetOpen || !recheckOnShutRef.current) return;
    recheckOnShutRef.current = false;
    recheckEnd();
  }, [recheckEnd, waitingSheetOpen]);

  // The bar under the video (§6.3): previous, the list, next.
  const steps = useStepVideo({
    session,
    storage,
    videoId,
    source,
    onStart: autoNext.cancel,
    onBusy: setStepping,
    beforeSwitch: async () => {
      stopDictationPlayback();
      dictation.flush();
      await flushWatchPosition();
      await flushBackgroundPlace();
      await storage.flush();
    },
    onSwitch: (next, from, captioned) => {
      // Without captions there is Xem, and Mẫu câu's prompt to copy.
      const shown = captioned || phrasesMode ? mode : 'watch';
      // In Xem it plays by itself: waited for like the next video.
      if (shown === 'watch') autoNext.awaitStart();
      onAdvance?.(next, from, shown);
    },
  });
  steppingRef.current = steps.running;
  // A step still loading gives way to the learner's own work: an answer
  // being typed, a take. Without Phát nền nothing new starts out of sight.
  const cancelStep = steps.cancel;
  useEffect(() => {
    if (fieldTyping || takeRecording) cancelStep();
  }, [cancelStep, fieldTyping, takeRecording]);
  useEffect(
    () =>
      onAppBackground(() => {
        if (!backgroundAudioEnabledRef.current || !watchingRef.current) {
          cancelStep();
        }
      }),
    [cancelStep],
  );
  // The saved playlist knows the count before the list is read.
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const playlistId = source?.kind === 'playlist' ? source.playlistId : null;
  useEffect(() => {
    let cancelled = false;
    setSavedCount(null);
    if (playlistId === null) return;
    void readPlaylists(mobileStorageArea)
      .then(({ playlists }) => {
        const saved = playlists.find((item) => item.playlistId === playlistId);
        if (!cancelled) setSavedCount(saved?.videoCount ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [playlistId]);
  const barInfo = videoBarOf(
    session,
    { videoId, source },
    queued,
    savedCount,
  );
  // Out of the way while Focus chrome is hidden, while typing or
  // recording, and in fullscreen.
  const videoBar = hideChrome || gameFolded || fullscreenStage ? null : barInfo;

  // A/B work is not pulled from under the learner: starting it drops a retry
  // still waiting, and captions already here wait until it is off screen.
  // An A/B panel left open in another mode is not on screen.
  const abPanelShown = manualAbAvailable && manualAb.panelOpen;
  const abStarted = abPanelShown || takeRecording;
  useEffect(() => {
    if (abStarted) cancelReread();
  }, [abStarted]);
  const abOnScreen = abPanelShown || manualTraining;
  useEffect(() => {
    if (!captionsArrived || abOnScreen || takeRecording) return;
    setCaptionsArrived(false);
    // The player is mounted anew: it starts from what is saved now.
    void flushWatchPosition().then(retryPlayer);
  }, [abOnScreen, captionsArrived, takeRecording]);
  const gameView =
    ((dictationMode && !uncaptioned) || (luyenMode && segments.length > 0)) &&
    game.enabled &&
    game.profile !== null &&
    game.play !== null
      ? dictationGameBattleView({
          profile: game.profile,
          play: game.play,
          reward: shownReward,
          armedSkill: game.armedSkill,
        })
      : null;
  const [cardOpen, setCardOpen] = useState(false);
  const openedCard = cardOpen ? (gameView?.result?.card ?? null) : null;
  if (cardOpen && openedCard === null) setCardOpen(false);
  useBackDismiss(openedCard !== null, () => setCardOpen(false));
  const shownScripture = useAfterStrike(game.enabled ? game.scripture : null, {
    onScreen: shownReward?.scriptureId === game.scripture,
    checked: dictationMode
      ? dictation.entry?.status === 'checked'
      : luyenMode && luyenCheckResult !== null,
    sentence: sentenceName,
    recording: takeRecording,
  });
  const bossPage =
    shownScripture === null
      ? null
      : dictationGameBattlePage(shownScripture, game.reward);
  useBackDismiss(bossPage !== null, game.dismissScripture);

  // Background mid-take: discard the in-progress recording/transcript; the
  // video pause + loop stop above still apply. Nothing auto-resumes.
  // iOS also reports inactive for its permission prompt and Control Centre,
  // so a take still waiting for permission and a finished take are kept.
  useEffect(
    () =>
      onAppBackground(() => {
        const current = recorderRef.current;
        const capturing =
          current.stage === 'recording' ||
          (current.stage === 'requesting' && current.permission === 'granted');
        if (capturing) {
          current.reset();
          liveStartedRef.current = false;
          void liveRef.current.resetSession();
        } else if (current.isPlayingTake) {
          current.toggleTakePlayback();
        }
        setLuyenCheckResult(null);
      }),
    [],
  );

  // Another video under this screen: the last one's take and results go.
  const takeVideoRef = useRef(videoId);
  useEffect(() => {
    if (takeVideoRef.current === videoId) return;
    takeVideoRef.current = videoId;
    recorderRef.current.reset();
    liveStartedRef.current = false;
    void liveRef.current.resetSession();
    setLuyenCheckResult(null);
    prevLuyenSegmentRef.current = null;
    luyenRowPlayRef.current = null;
    dictationRowPlayRef.current = null;
  }, [videoId]);

  const luyenGate = drillCheckGate({
    hasTake: recorder.take !== null,
    hasTarget:
      effectiveSegment !== null &&
      dictationWordCount(effectiveSegment.text) > 0,
    ready: live.ready,
    supported: live.supported,
    status: live.status,
    text: live.text,
    error: live.error,
  });

  // Changing the Luyện sentence — or the manual A/B range (#175) — discards
  // the take, transcript and any shown diff, and ends sample playback.
  const luyenSegmentId = effectiveSegment?.id ?? null;
  const prevLuyenSegmentRef = useRef<string | null>(null);
  const luyenRowPlayRef = useRef<string | null>(null);
  useEffect(() => {
    if (!luyenMode || luyenSegmentId === null) return;
    const previous = prevLuyenSegmentRef.current;
    prevLuyenSegmentRef.current = luyenSegmentId;
    // Consume the row-play marker on every observation (see the dictation
    // effect): a Phát tap on the current row must not leave a stale
    // marker that suppresses a later segment-change stop.
    const rowPlaySegmentId = luyenRowPlayRef.current;
    luyenRowPlayRef.current = null;
    if (previous === null) {
      // First Luyện segment (#210): stop any continuous playback carried
      // over from Xem, unless the row's Phát button just started a pass.
      if (rowPlaySegmentId !== luyenSegmentId) {
        adapterRef.current?.pause();
      }
      return;
    }
    if (previous === luyenSegmentId) return;
    if (rowPlaySegmentId !== luyenSegmentId) {
      stopDictationPlayback();
    }
    recorderRef.current.reset();
    liveStartedRef.current = false;
    void liveRef.current.resetSession();
    setLuyenCheckResult(null);
  }, [luyenMode, luyenSegmentId, stopDictationPlayback]);
  // Nghe chép → Luyện or Mẫu câu keeps the practice player enabled, so end its
  // pass (and any cut-pass notice) here; the same on the way out of Mẫu câu.
  // The leaving-Luyện effect covers the way out of Luyện.
  const wasPhrasesModeRef = useRef(false);
  useEffect(() => {
    if (luyenMode || phrasesMode || wasPhrasesModeRef.current) {
      stopDictationPlayback();
    }
    wasPhrasesModeRef.current = phrasesMode;
  }, [luyenMode, phrasesMode, stopDictationPlayback]);
  const wasLuyenModeRef = useRef(false);
  useEffect(() => {
    if (wasLuyenModeRef.current && !luyenMode) {
      stopDictationPlayback();
      recorderRef.current.reset();
      liveStartedRef.current = false;
      void liveRef.current.resetSession();
      setLuyenCheckResult(null);
      prevLuyenSegmentRef.current = null;
      // Consume any pending row-play marker too: tapping Phát on the
      // current row, leaving Luyện and re-entering the same segment
      // must not suppress the first-entry pause (#210 review).
      luyenRowPlayRef.current = null;
    }
    wasLuyenModeRef.current = luyenMode;
  }, [luyenMode, stopDictationPlayback]);

  // Every finished take on a captioned sentence is one practiced attempt
  // (extension parity for the "Đã luyện" strip + list chips): append when
  // a take appears. A manual A/B range has no stored segment to mark, so
  // its takes never write progress.
  const prevTakeRef = useRef<Take | null>(null);
  const recorderTake = recorder.take;
  useEffect(() => {
    if (recorderTake !== null && prevTakeRef.current === null) {
      const segment = effectiveSegment;
      if (segment !== null && !manualTraining) {
        void appendSegmentAttempt(storage, videoId, segment.id)
          .then((progress) => {
            setStoredProgress(progress);
            setProgressLoaded(true);
          })
          .catch(() => undefined);
      }
    }
    prevTakeRef.current = recorderTake;
  }, [effectiveSegment, manualTraining, recorderTake, storage, videoId]);

  const handleLuyenPlayRange = (startMs: number, endMs: number) => {
    if (!luyenMode || effectiveSegment === null) return;
    if (player.status !== 'ready' || soundBlocked) return;
    if (
      recorder.stage === 'recording' ||
      recorder.stage === 'requesting' ||
      recorder.isPlayingTake
    ) {
      return;
    }
    segmentPlayer.playSegment(
      { ...effectiveSegment, startMs, endMs },
      luyen.rate,
    );
  };

  const handleLuyenPlaySample = () => {
    const segment = effectiveSegment;
    if (segment === null) return;
    if (
      recorderRef.current.stage === 'recording' ||
      recorderRef.current.stage === 'requesting'
    ) {
      return;
    }
    segmentPlayer.playSegment(segment, luyen.rate);
  };

  // Per-row Phát (#210): select the sentence and start its one pass; the
  // segment-change effect above yields via luyenRowPlayRef.
  const handleLuyenPlayRow = (index: number) => {
    const segment = segments[index];
    if (segment === undefined) return;
    if (recorder.stage === 'recording' || recorder.stage === 'requesting') {
      return;
    }
    if (recorder.isPlayingTake) recorder.toggleTakePlayback();
    luyenRowPlayRef.current = segment.id;
    luyen.select(index);
    segmentPlayer.playSegment(segment, luyen.rate);
  };

  const handleStopPlayback = () => {
    stopDictationPlayback();
    if (recorderRef.current.isPlayingTake) {
      recorderRef.current.toggleTakePlayback();
    }
  };

  /** **Tiếp tục câu** after an ad or a jump cut the pass (§8.2). */
  const handleResumePass = () => {
    handleStopPlayback();
    segmentPlayer.resume(
      dictationMode ? (dictation.session?.rate ?? 1) : luyen.rate,
    );
  };

  const handleStopRecord = () => {
    if (recorderRef.current.stage === 'recording') {
      void recorderRef.current.stop();
    } else {
      recorderRef.current.reset();
    }
  };

  const handleLuyenRetry = () => {
    stopDictationPlayback();
    recorderRef.current.reset();
    liveStartedRef.current = false;
    void liveRef.current.resetSession();
    setLuyenCheckResult(null);
  };

  // Manual A/B (#175): setting/nudging points ends any preview pass;
  // returning to the panel discards the take so a changed range never
  // inherits the previous range's recording or transcript.
  const handleManualSetA = () => {
    stopDictationPlayback();
    manualAb.setA();
  };

  const handleManualSetB = () => {
    stopDictationPlayback();
    manualAb.setB();
  };

  const handleManualNudge = (which: 'a' | 'b', deltaMs: number) => {
    stopDictationPlayback();
    manualAb.nudge(which, deltaMs);
  };

  const handleManualPreview = () => {
    if (manualAb.segment === null) return;
    // Same rate as the card's Nghe mẫu: preview must not reset the
    // learner's chosen speed back to 1x.
    segmentPlayer.playSegment(manualAb.segment, luyen.rate);
  };

  const handleStartManualTraining = () => {
    stopDictationPlayback();
    manualAb.startTraining();
  };

  const handleEditManualRange = () => {
    handleLuyenRetry();
    manualAb.editRange();
  };

  const handleLuyenCheck = () => {
    const segment = effectiveSegment;
    // Manual ranges have no target text: the gate already blocks them, and
    // this guard keeps a stale click from ever committing a game check.
    if (segment === null || manualTraining || !luyenGate.canCheck) return;
    const result = buildDrillCheckResult({
      target: segment.text,
      transcript: liveRef.current.text,
      ignoreEdgeExtras:
        player.status === 'ready'
          ? player.dictationIgnoreEdgeExtras
          : true,
    });
    setLuyenCheckResult(result);
    // Only Kiểm tra commits to the game (#174): retry/skip/next never
    // reach onChecked, and the shared counted set dedupes per sentence.
    if (result !== null) {
      markChecked();
      game.onChecked(
        videoId,
        segment.id,
        result,
        null,
        rewardSentenceKey(videoId, segment.id, 'practice'),
      );
    }
  };

  const handleDictationPlay = () => {
    const segment = dictation.segment;
    if (segment === null || dictation.session === null) return;
    markPlayed(segment.id);
    segmentPlayer.playSegment(segment, dictation.session.rate);
  };

  const handleDictationRetry = () => {
    const segment = dictation.segment;
    const rate = dictation.session?.rate;
    // A boss page still behind its strike opens on this tap: no replay
    // under it.
    const pageOpensNow = bossPageOpensNow(
      game.enabled ? game.scripture : null,
      shownReward,
      dictation.entry?.status === 'checked',
    );
    dictation.retry();
    if (
      segment !== null &&
      rate !== undefined &&
      !soundBlocked &&
      !pageOpensNow
    ) {
      markPlayed(segment.id);
      segmentPlayer.playSegment(segment, rate);
    }
  };

  const handleDictationReveal = () => {
    stopDictationPlayback();
    dictation.reveal();
  };

  // Extension parity: Kiểm tra stops the pass just like Xem đáp án —
  // the sentence is being judged, not still playing underneath.
  const handleDictationCheck = () => {
    stopDictationPlayback();
    dictation.check();
  };

  // Extension parity: a rate change applies to the pass already
  // playing, not only to the next one.
  const handleDictationRateChange = (rate: DictationRate) => {
    dictation.setRate(rate);
    adapterRef.current?.setRate(rate);
  };

  const handleLuyenRateChange = (rate: number) => {
    luyen.setRate(rate);
    adapterRef.current?.setRate(rate);
  };

  // Hardware-keyboard shortcuts in Luyện (P2-6): same keys as the extension
  // (Space/S/A/D/Q/R) while no sheet, field or interactive control has focus.
  const luyenShortcutsRef = useRef({
    handleStopPlayback,
    handleLuyenPlaySample,
    handleLuyenRateChange,
    luyen,
    segmentPlayer,
  });
  useLayoutEffect(() => {
    luyenShortcutsRef.current = {
      handleStopPlayback,
      handleLuyenPlaySample,
      handleLuyenRateChange,
      luyen,
      segmentPlayer,
    };
  });
  useEffect(() => {
    if (!luyenMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.tagName === 'SUMMARY' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'button')
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]') !== null) return;
      const key = event.key.toLowerCase();
      if (
        event.repeat &&
        key !== 'q' &&
        key !== 'r'
      ) {
        return;
      }
      const {
        handleStopPlayback,
        handleLuyenPlaySample,
        handleLuyenRateChange,
        luyen,
        segmentPlayer,
      } = luyenShortcutsRef.current;
      const takeRecording =
        recorderRef.current.stage === 'recording' ||
        recorderRef.current.stage === 'requesting';
      if (key === ' ') {
        event.preventDefault();
        if (segmentPlayer.playing) handleStopPlayback();
        else if (!takeRecording) handleLuyenPlaySample();
      } else if (key === 's') {
        event.preventDefault();
        handleStopPlayback();
      } else if (key === 'a') {
        event.preventDefault();
        if (!takeRecording) luyen.previous();
      } else if (key === 'd') {
        event.preventDefault();
        if (!takeRecording) luyen.next();
      } else if (key === 'q' || key === 'r') {
        event.preventDefault();
        const current = nearestPlaybackRate(luyen.rate);
        const index = PLAYBACK_RATES.indexOf(current);
        const next = PLAYBACK_RATES[index + (key === 'q' ? -1 : 1)];
        if (next !== undefined) handleLuyenRateChange(next);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [luyenMode]);

  // Per-row Phát (#210): select the queue sentence and play it once,
  // still concealed; the segment-change effect above yields via ref.
  const handleDictationPlayRow = (index: number) => {
    const segment = segments[index];
    const rate = dictation.session?.rate;
    if (segment === undefined || rate === undefined) return;
    dictationRowPlayRef.current = segment.id;
    markPlayed(segment.id);
    dictation.select(segment.id);
    segmentPlayer.playSegment(segment, rate);
  };

  // The memoized list gets callbacks that never change; the ref always holds
  // the latest handlers, so a row plays with today's rate and recorder state.
  const rowPlayRef = useRef({
    luyen: handleLuyenPlayRow,
    dictation: handleDictationPlayRow,
  });
  useLayoutEffect(() => {
    rowPlayRef.current = {
      luyen: handleLuyenPlayRow,
      dictation: handleDictationPlayRow,
    };
  });
  const playLuyenRow = useCallback(
    (index: number) => rowPlayRef.current.luyen(index),
    [],
  );
  const playDictationRow = useCallback(
    (index: number) => rowPlayRef.current.dictation(index),
    [],
  );
  // Typing a draft keeps `entries`, so the queue chips keep their sets.
  const dictationEntries = dictation.session?.entries;
  const queueIds = useMemo(() => {
    const session = { entries: dictationEntries ?? {} };
    return {
      checked: dictationCheckedIds(session),
      revealed: dictationRevealedIds(session),
      skipped: dictationSkippedIds(session),
    };
  }, [dictationEntries]);

  const title =
    opened !== undefined
      ? opened.video.title
      : player.status === 'not-found'
        ? 'Không tìm thấy video'
        : player.status === 'loading'
          ? 'Đang tải…'
          : 'Lỗi phát video';
  const mainView = watchMainView({
    playerStatus: player.status,
    watching,
    segmentCount: segments.length,
    captionsRead: videoOpened,
  });
  const mountNotice =
    player.status === 'mount-failed' && player.code !== null
      ? playerErrorNotice(player.code)
      : null;

  const practicedCount = segments.reduce(
    (total, segment) =>
      total +
      ((storedProgress?.riffState[segment.id]?.attempts ?? 0) > 0 ? 1 : 0),
    0,
  );

  // Xem explain target (#236): the currently playing sentence,
  // offered only when AI is configured (probe above) and the text
  // is sentence-like — the same gate as the reader offer.
  const watchExplainSegment =
    btwConfigured &&
    heldWatchSegment !== null &&
    isSentenceLikeSelection(heldWatchSegment.text)
      ? heldWatchSegment
      : null;
  const quizSentences = quizContextSentences(
    segments,
    segments[activeIndex]?.id ?? null,
  );
  const explainDictationSegment =
    btwConfigured &&
    dictation.segment !== null &&
    isSentenceLikeSelection(dictation.segment.text)
      ? dictation.segment
      : null;

  // Xem subtitles: the shared `pageSubtitleInVideo` placement chooses the
  // in-video overlay or the row under the frame (owner request 2027-01-01).
  // Visibility stays Xem-only and hidden during Nghe chép/Luyện, suspected
  // ads, before the first/after the last sentence, or when the learner turns
  // subtitles off; sentence gaps keep the last active sentence.
  const subtitleInVideo = readyPlayer?.pageSubtitleInVideo ?? false;
  const transcriptStyle =
    readyPlayer?.transcriptStyle ?? DEFAULT_TRANSCRIPT_STYLE;
  const subtitleView =
    readyPlayer !== null
      ? resolveSubtitleOverlay({
          enabled: readyPlayer.pageSubtitle,
          watching,
          adSuspected,
          text: activeWatchSegment?.text ?? null,
          translation: activeViText,
          translationEnabled: readyPlayer.translationEnabled,
          style: readyPlayer.pageSubtitleStyle,
          theme: document.documentElement.classList.contains('dark')
            ? 'dark'
            : 'light',
          surface: subtitleInVideo ? 'in-video' : 'below',
        })
      : null;

  // One DrillCard for both range sources: captioned segments and the
  // manual A/B range only differ in the context label/edit affordance.
  const drillCard =
    effectiveSegment !== null ? (
      <DrillCard
        disabled={player.status !== 'ready'}
        meter={recorder.meter}
        checkGate={luyenGate}
        checkResult={luyenCheckResult}
        currentIndex={effectiveIndex}
        autoStopMs={recorder.autoStopMs}
        errorKind={recorder.errorKind}
        hasTake={recorder.take !== null}
        live={{
          engine: live.engine,
          error: live.error,
          interim: live.interim,
          ready: live.ready,
          status: live.status,
          supported: live.supported,
          text: live.text,
          tinyasrModel: tinyasrModel.status,
        }}
        permission={recorder.permission}
        rangeSource={manualTraining ? 'manual' : 'segment'}
        rate={luyen.rate}
        recorderStage={recorder.stage}
        samplePlaying={segmentPlayer.playing}
        sampleLoading={segmentPlayer.loading}
        sentenceTranslation={luyenTranslation}
        soundDisabled={soundBlocked}
        segment={effectiveSegment}
        takePlaybackError={recorder.takePlaybackError}
        takePlaying={recorder.isPlayingTake}
        total={effectiveTotal}
        onCheck={handleLuyenCheck}
        onEditManualRange={manualTraining ? handleEditManualRange : undefined}
        onExplainSentence={
          btwConfigured &&
          effectiveSegment !== null &&
          isSentenceLikeSelection(effectiveSegment.text)
            ? (trigger) =>
                openExplainForSentence(effectiveSegment.text, trigger)
            : undefined
        }
        onNext={luyen.next}
        onPlaySample={handleLuyenPlaySample}
        onPlayRange={handleLuyenPlayRange}
        onPrevious={luyen.previous}
        onRateChange={handleLuyenRateChange}
        onRecord={() => void recorder.start()}
        onRetry={handleLuyenRetry}
        onSkip={luyen.skip}
        onStopPlayback={handleStopPlayback}
        onStopRecord={handleStopRecord}
        onToggleTakePlayback={recorder.toggleTakePlayback}
      />
    ) : null;

  return (
    <main className="relative flex min-h-0 flex-1 flex-col">
      {hideChrome ? (
        <div className="hidden">
          {notice?.({ hold: gameFolded, refocus: refocusTitle })}
        </div>
      ) : (
        <>
          <header className="flex items-center gap-3 px-4 py-2.5">
            <Button
              aria-label="Quay lại"
              className="size-11 shrink-0"
              onClick={onBack}
              size="icon"
              type="button"
              variant="outline"
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
            </Button>
            {/* The video title lives under the video when not in Focus
                (owner 2027-01-02), so the header only carries the controls. */}
            <div className="min-w-0 flex-1" />
            {readyPlayer !== null && lookupEnabled ? (
              <Button
                aria-label="Tra từ"
                className="size-11 shrink-0"
                onClick={(event) => {
                  lookupTriggerRef.current = event.currentTarget;
                  openLookupManual();
                }}
                ref={lookupTriggerRef}
                size="icon"
                type="button"
                variant="outline"
              >
                <Search aria-hidden="true" className="size-5" />
              </Button>
            ) : null}
            {/* Hidden entirely while `/btw` is off (owner 2026-12-13, same
                rule as Home); enabled-but-unconfigured keeps the locked hint. */}
            {readyPlayer !== null &&
            readyPlayer.aiBtwEnabled &&
            !dictationMode ? (
              <Button
                aria-label={
                  btwAvailable
                    ? 'Hỏi AI về video (/btw)'
                    : 'Hỏi AI về video (/btw) chưa sẵn sàng'
                }
                aria-disabled={!btwAvailable}
                className="size-11 shrink-0"
                onClick={(event) => {
                  if (!btwAvailable) {
                    setBtwHintOpen(true);
                    return;
                  }
                  btwTriggerRef.current = event.currentTarget;
                  setBtwHintOpen(false);
                  btw.openWith('');
                  setBtwSheetOpen(true);
                }}
                ref={btwTriggerRef}
                size="icon"
                type="button"
                variant="outline"
              >
                <Sparkles aria-hidden="true" className="size-5" />
              </Button>
            ) : null}
            <Button
              aria-label={focus ? 'Thoát tập trung' : 'Chế độ tập trung'}
              aria-pressed={focus}
              className="size-11 shrink-0"
              onClick={() => onFocusChange(!focus)}
              size="icon"
              type="button"
              variant={focus ? 'default' : 'outline'}
            >
              <Focus aria-hidden="true" className="size-5" />
            </Button>
          </header>

          {notice?.({ hold: gameFolded, refocus: refocusTitle })}

          {btwHintOpen &&
          readyPlayer !== null &&
          readyPlayer.aiBtwEnabled &&
          !dictationMode ? (
            <BtwLockedHintBanner
              hint={btwLockedHint}
              onClose={() => setBtwHintOpen(false)}
            />
          ) : null}
        </>
      )}

      {/* Wrapper owns the 16:9 box: the YouTube API replaces a child of the
          host div with its iframe at mount, so aspect/size live here and
          the iframe fills it via width/height 100%.
          The outer stage switches between `contents` (normal sticky video)
          and a fixed fullscreen stage without remounting the iframe, so
          the subtitle overlay stays on top in fullscreen. Both the
          maximize and minimize buttons use the same 1.5s tap-revealed
          overlay; the stage/body/button wrappers always exist in the tree
          so the iframe's sibling order never changes. */}
      <div
        className={
          fullscreenStage
            ? 'fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black'
            : 'contents'
        }
        data-own-drag={fullscreenStage ? '' : undefined}
        onPointerDown={
          fullscreenStage ? () => revealFullscreenToggle() : undefined
        }
      >
        <div
          // The end card covers the video, so no tap on it could bring the
          // button back: it stays while the card is up.
          className={
            fullscreenStage &&
            (fullscreenToggleVisible ||
              fullscreenExitFallback ||
              autoNext.card !== null)
              ? 'absolute z-20'
              : 'hidden'
          }
          style={{
            top: 'max(8px, env(safe-area-inset-top), var(--safe-area-inset-top, 0px))',
            right:
              'max(8px, env(safe-area-inset-right), var(--safe-area-inset-right, 0px))',
          }}
        >
          <FullscreenToggleButton
            icon={<Minimize2 aria-hidden="true" className="size-5" />}
            label="Thoát toàn màn hình"
            onClick={() => setFullscreen(false)}
          />
        </div>
        {fullscreenStage && stageLine !== null ? (
          <p
            aria-hidden="true"
            className="video-scrim pointer-events-none absolute inset-x-0 bottom-0 z-20 px-4 pt-2 text-center text-sm font-bold"
            style={{
              paddingBottom:
                'max(8px, env(safe-area-inset-bottom), var(--safe-area-inset-bottom, 0px))',
            }}
          >
            {stageLine}
          </p>
        ) : null}
        <div
          ref={videoFrameRef}
          className="relative mx-auto aspect-video shrink-0 overflow-hidden bg-black [container-type:inline-size] [&_iframe]:block [&_iframe]:h-full [&_iframe]:w-full"
          style={{
            width: fullscreenStage
              ? fullscreenVideoWidthCss()
              : videoWidthCss(),
            // Explicit width + centered self/side margins: the video frame
            // stays centered in both states instead of hugging the left edge.
            alignSelf: 'center',
          }}
        >
          <div ref={hostRef} className="h-full w-full" />
          {/* Paused-in-Xem play affordance (owner 2026-12-13): entering
              Xem can leave a black, control-less frame (autoplay refused
              by the WebView, then YouTube's own chrome fades), so a big
              centre play button appears whenever playback is stopped.
              The tap is a real gesture, so play() starts here even when
              autoplay was refused. Pointer events stay off outside the
              button so YouTube's seek/volume controls keep working. */}
          {watching &&
          player.status === 'ready' &&
          errorNotice === null &&
          autoNext.card === null &&
          (paused || starting) ? (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5">
              <button
                aria-busy={starting || undefined}
                aria-label={
                  starting ? 'Đang tải… Chạm để dừng' : 'Phát video'
                }
                className="btn-press pointer-events-auto flex size-16 items-center justify-center rounded-full border-2 border-primary-foreground bg-primary/80 text-primary-foreground shadow-lg active:bg-primary"
                onClick={starting ? cancelPlay : playWatch}
                type="button"
              >
                {starting ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-8 animate-spin motion-reduce:animate-none"
                  />
                ) : (
                  <Play
                    aria-hidden="true"
                    className="ml-0.5 size-8 fill-current"
                  />
                )}
              </button>
              {starting ? (
                <span className="rounded-md bg-card px-2 py-0.5 text-xs font-bold text-card-foreground">
                  Đang tải…
                </span>
              ) : null}
            </div>
          ) : null}
          {errorNotice !== null ? (
            // Covers YouTube's own "Video unavailable" card.
            <div
              className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-card p-3 text-center text-card-foreground"
              role="alert"
            >
              <p className="text-sm leading-snug font-bold">
                {errorNotice.text}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1">
                <Button
                  className="min-h-11 px-3 text-sm font-bold"
                  onClick={errorNotice.retry ? retryPlayer : onBack}
                  type="button"
                  variant="outline"
                >
                  {errorNotice.retry ? 'Thử lại' : 'Chọn video khác'}
                </Button>
                {errorNotice.retry ? null : (
                  <RereadButton busy={rereading} onRetry={rereadAndRetry} />
                )}
              </div>
            </div>
          ) : subtitleInVideo &&
            subtitleView !== null &&
            autoNext.card === null ? (
            <InVideoSubtitle lookupEnabled={lookupEnabled} view={subtitleView} />
          ) : null}
          {autoNext.card !== null ? (
            <UpNextCard
              card={autoNext.card}
              onCancel={autoNext.cancel}
              onPlayNow={autoNext.playNow}
            />
          ) : null}
          {/* Above the end card (z-20 over z-15), where it does not wait for
              a tap on the video. */}
          {!fullscreenStage &&
          (autoNext.card !== null ||
            (player.status === 'ready' &&
              errorNotice === null &&
              fullscreenToggleVisible)) ? (
            <div className="absolute top-2 right-2 z-20">
              <FullscreenToggleButton
                icon={<Maximize2 aria-hidden="true" className="size-5" />}
                label="Phóng to video"
                onClick={() => setFullscreen(true)}
              />
            </div>
          ) : null}
        </div>
      </div>

      {!subtitleInVideo &&
      !fullscreenStage &&
      subtitleView !== null &&
      errorNotice === null &&
      autoNext.card === null ? (
        <BelowVideoSubtitle lookupEnabled={lookupEnabled} view={subtitleView} />
      ) : null}

      {/* Title under the video (after the below-video subtitle row when
          present); hidden with the chrome in Focus and while fullscreen. */}
      {!hideChrome && !fullscreenStage ? (
        <div className="shrink-0 px-4 pt-2">
          <h1
            className="m-0 line-clamp-2 text-base leading-snug font-black break-words"
            data-player-title=""
            ref={titleRef}
            tabIndex={-1}
          >
            {title}
          </h1>
        </div>
      ) : null}

      {/* Says the card once, and why auto-next stopped. */}
      <p className="sr-only" data-up-next-announcement="" role="status">
        {autoNext.card?.phase === 'counting'
          ? `Tiếp theo: ${autoNext.card.title}. Tự phát sau ${COUNTDOWN_MS / 1000} giây.`
          : (stopLine ?? '')}
      </p>
      {stopLine !== null ? (
        // The status above says it; this is for the eye.
        <p
          aria-hidden="true"
          className="shrink-0 px-4 pt-1.5 text-xs leading-snug font-bold text-muted-foreground"
          data-auto-next-message=""
        >
          {stopLine}
        </p>
      ) : null}

      {videoBar === null ? null : (
        <VideoBar
          busy={steps.busy !== null}
          ended={steps.ended}
          failed={steps.failed}
          info={videoBar}
          onList={openVideoSheet}
          onStep={steps.step}
          videoId={videoId}
        />
      )}

      {/* Mode tabs hide while Focus chrome is hidden; an edge tap reveals
          them with the header, and AppShell shows the bottom nav too.
          Wrapper overrides keep the ≥44pt targets (spec §10) and the
          full-width segmented layout the desktop control does not provide. */}
      {hideChrome ? null : (
        <div className="shrink-0 px-4 py-2">
          <div className="[&_[data-slot='toggle-group']]:w-full [&_[data-slot='toggle-group-item']]:min-h-11 [&_[data-slot='toggle-group-item']]:min-w-0 [&_[data-slot='toggle-group-item']]:flex-1 [&_[data-slot='toggle-group-item']]:basis-0 [&_[data-slot='toggle-group-item']]:truncate [&_[data-slot='toggle-group-item']]:px-1">
            <ModeToggle mode={mode} onChange={onModeChange} />
          </div>
        </div>
      )}

      {/* Translation bar (#181): Xem only, hidden while dịch is off
          unless the explain button (#236) has a configured-AI target.
          Opens the Dịch sheet; retry appears only on a failed load.
          Kept visible while Focus hides the rest of the chrome (owner
          2027-01-02): with the mode tabs gone it needs its own top
          padding or it hugs the video. */}
      {watching && player.status === 'ready' ? (
        // Sized against the text: one line on a narrow screen with large
        // text too, the status giving way first.
        <div className="@container shrink-0">
          <div
            className={`flex items-center gap-1.5 px-4 pb-2 @max-[17rem]:gap-1 @max-[17rem]:px-[12px] ${hideChrome ? 'pt-2' : ''}`}
          >
            {segments.length > 0 && player.translationEnabled ? (
              <Button
                className="min-h-11 shrink-0 px-3 text-sm @max-[24rem]:px-2"
                onClick={(event) => {
                  translationTriggerRef.current = event.currentTarget;
                  setTranslationSheetOpen(true);
                }}
                ref={translationTriggerRef}
                type="button"
                variant="outline"
              >
                <Languages
                  aria-hidden="true"
                  className="size-4 @max-[24rem]:hidden"
                />
                Dịch
              </Button>
            ) : null}
            {watchExplainSegment !== null ? (
              <Button
                aria-label="Giải thích câu đang phát"
                className="min-h-11 shrink-0 px-3 text-sm @max-[24rem]:px-2"
                onClick={(event) =>
                  openExplainForSentence(
                    watchExplainSegment.text,
                    event.currentTarget,
                  )
                }
                type="button"
                variant="outline"
              >
                <Sparkles
                  aria-hidden="true"
                  className="size-4 @max-[24rem]:hidden"
                />
                Giải thích
              </Button>
            ) : null}
            {quizSentences.length > 0 ? (
              <Button
                aria-haspopup="dialog"
                className="min-h-11 shrink-0 px-3 text-sm @max-[24rem]:px-2"
                disabled={player.status !== 'ready' || soundBlocked}
                onClick={(event) => {
                  quizTriggerRef.current = event.currentTarget;
                  setQuizSheetOpen(true);
                }}
                ref={quizTriggerRef}
                type="button"
                variant="outline"
              >
                <ListChecks
                  aria-hidden="true"
                  className="size-4 @max-[24rem]:hidden"
                />
                Quiz
              </Button>
            ) : null}
            {/* Its own width decides what of the status is drawn: whole, or
                left to screen readers. */}
            <div className="@container flex min-w-0 flex-1 items-center gap-1.5">
              {segments.length > 0 && translationCopy.label.length > 0 ? (
                <Badge
                  className="shrink-0 @max-[3.75rem]:sr-only border-2 border-foreground bg-secondary text-[10px] font-black text-secondary-foreground"
                  variant="secondary"
                >
                  {translationCopy.label}
                </Badge>
              ) : null}
              {segments.length > 0 && translationCopy.hint !== null ? (
                <span className="min-w-0 truncate @max-[7rem]:sr-only text-[11px] leading-snug font-bold text-muted-foreground">
                  {translationCopy.hint}
                </span>
              ) : null}
            </div>
            {segments.length > 0 && translationCopy.canRetry ? (
              <Button
                // Says the failure where the status has no room.
                aria-label={`${translationCopy.label}. Thử lại tải bản dịch`}
                className="size-[44px] shrink-0 border-destructive text-destructive"
                onClick={vi.retry}
                size="icon"
                type="button"
                variant="outline"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
              </Button>
            ) : null}
            <SleepButton onOpen={openSleepSheet} timer={session.sleep} />
          </div>
        </div>
      ) : null}

      {/* The game only above the practice cards, like the extension footer:
          Xem never shows it, and a manual A/B range cannot commit checks. */}
      <PracticePanel
        focus={hideChrome}
        game={
          gameView === null
            ? null
            : {
                view: gameView,
                compact: gameFolded,
                onArm: game.arm,
                onOpenCard: () => setCardOpen(true),
              }
        }
        icon={dictationMode ? 'headphones' : 'captions'}
        progress={
          !videoOpened
            ? null
            : dictationMode && dictation.summary !== null
              ? {
                  label: 'Đã chép',
                  total: dictation.summary.total,
                  value: dictation.summary.attempted,
                }
              : luyenMode && progressLoaded
                ? {
                    label: 'Đã luyện',
                    total: segments.length,
                    value: practicedCount,
                  }
                : null
        }
      />

      {soundBlocked ? null : (dictationMode || luyenMode || phrasesMode) &&
        (segmentPlayer.interrupted || segmentPlayer.slow) ? (
        <PlaybackNotice
          action={segmentPlayer.slow ? 'Thử lại' : 'Tiếp tục câu'}
          className={manualAbAvailable && hideChrome ? 'mt-2' : ''}
          onAction={handleResumePass}
          text={
            segmentPlayer.slow
              ? SLOW_LOAD_COPY
              : 'Video đã nhảy khỏi câu, có thể do quảng cáo.'
          }
        />
      ) : watching && watchSlow && !adSuspected ? (
        <PlaybackNotice
          action="Thử lại"
          className={hideChrome ? 'mt-2' : ''}
          onAction={playWatch}
          text={SLOW_LOAD_COPY}
        />
      ) : null}

      {adSuspected && !soundBlocked ? (
        <p className="shrink-0 bg-secondary px-4 py-2 text-sm font-bold text-secondary-foreground" role="status">
          {segments.length === 0
            ? 'Có thể đang quảng cáo.'
            : 'Có thể đang quảng cáo — phụ đề tạm ẩn, phát hết quảng cáo sẽ hiện lại.'}
        </p>
      ) : null}

      {mainView === 'not-found' ? (
        <p className="px-4 py-3 font-bold text-destructive" role="alert">
          Không tìm thấy video này trong thư viện. Quay lại Home và mở lại từ
          danh sách.
        </p>
      ) : mainView === 'load-failed' ? (
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-destructive">
            Không đọc được dữ liệu video trên máy. Thử lại sau ít phút.
          </p>
          <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
        </div>
      ) : mainView === 'mount-failed' ? (
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-destructive">
            {mountNotice?.text ??
              'Video không mở được ngay trong app. Chủ video có thể không cho nhúng, hoặc mạng đang gián đoạn.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {mountNotice !== null && !mountNotice.retry ? (
              <>
                <Button
                  className="min-h-11 px-3"
                  onClick={onBack}
                  type="button"
                  variant="outline"
                >
                  Chọn video khác
                </Button>
                <RereadButton busy={rereading} onRetry={rereadAndRetry} />
              </>
            ) : (
              <RetryButton onRetry={retryPlayer} />
            )}
            <a
              className="btn-press min-h-[44px] rounded-lg bg-background px-3 text-foreground"
              href={`https://www.youtube.com/watch?v=${videoId}`}
              rel="noreferrer"
              target="_blank"
            >
              Mở trên YouTube
            </a>
          </div>
        </div>
      ) : mainView === 'empty-transcript' ? (
        // The video plays on: one quiet line where the sentences would be.
        <div className="flex min-h-0 flex-1 flex-col items-start gap-2 overflow-y-auto px-4 pt-1 pb-[calc(0.25rem+var(--tab-bar-clearance))]">
          <p className="text-sm text-muted-foreground" role="status">
            {CAPTION_GAP_COPY[captionGap]}
          </p>
          {captionsFailed ? (
            <RereadButton
              busy={rereading}
              onRetry={retryCaptions}
              variant="outline"
            />
          ) : null}
        </div>
      ) : luyenMode ? (
        manualTraining && drillCard !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div
              className={`${PINNED_CARD} ${hideChrome ? 'pt-2' : ''}`}
              data-lookup-scope=""
            >
              {drillCard}
            </div>
          </div>
        ) : segments.length === 0 ? (
          player.status !== 'ready' ? (
            <p className="px-4 py-3 text-sm font-bold text-muted-foreground">
              Đang tải…
            </p>
          ) : manualAb.panelOpen ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(1rem+var(--tab-bar-clearance))]">
              <ManualAbPanel
                currentTimeMs={manualAb.currentTimeMs}
                draft={manualAb.draft}
                disabled={player.status !== 'ready'}
                playing={segmentPlayer.playing}
                loading={segmentPlayer.loading}
                soundDisabled={soundBlocked}
                onNudge={handleManualNudge}
                onPlayPreview={handleManualPreview}
                onStopPreview={stopDictationPlayback}
                onSetA={handleManualSetA}
                onSetB={handleManualSetB}
                onStartTraining={handleStartManualTraining}
              />
            </div>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-[calc(1rem+var(--tab-bar-clearance))]">
              <section
                aria-label="Không có phụ đề"
                className="comic-panel p-3"
                role="alert"
              >
                <p className="font-bold text-destructive">
                  {captionsFailed
                    ? CAPTION_GAP_COPY[captionGap]
                    : 'Video này không có phụ đề.'}
                </p>
                <p className="mt-1 text-[11px] leading-snug font-bold text-muted-foreground">
                  Tự đặt đoạn A/B để luyện một lượt như câu thường.
                </p>
                {/* Labels wrap at large text; the two stay one height. */}
                <div className="mt-2 grid grid-cols-2 gap-1.5 [&>button]:h-auto [&>button]:py-2 [&>button]:leading-tight [&>button]:whitespace-normal">
                  {captionsFailed ? (
                    <RereadButton
                      busy={rereading}
                      onRetry={retryCaptions}
                      variant="outline"
                    />
                  ) : (
                    <Button
                      className="min-h-11 min-w-0 px-3 text-sm"
                      onClick={onBack}
                      type="button"
                      variant="outline"
                    >
                      Thử video khác
                    </Button>
                  )}
                  <Button
                    className="min-h-11 min-w-0 px-3 text-sm"
                    onClick={manualAb.openPanel}
                    type="button"
                  >
                    Luyện A/B thủ công
                  </Button>
                </div>
              </section>
            </div>
          )
        ) : luyen.loaded && luyen.segment !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className={PINNED_CARD} data-lookup-scope="">
              {drillCard}
            </div>
            <div
              className={LIST_UNDER_CARD}
              data-lookup-scope=""
              data-sentence-scroll=""
            >
              <SentenceList
                currentIndex={luyen.currentIndex}
                onPlay={playLuyenRow}
                pending={vi.pending}
                playDisabled={player.status !== 'ready' || soundBlocked}
                progress={storedProgress}
                segments={segments}
                transcriptStyle={transcriptStyle}
                translations={vi.bySegmentId}
              />
            </div>
          </div>
        ) : (
          <p className="px-4 py-3 text-sm font-bold text-muted-foreground">
            Đang tải câu luyện…
          </p>
        )
      ) : phrasesMode ? (
        <LessonPanel
          captionsFailed={uncaptioned && captionsFailed}
          focus={hideChrome}
          lesson={lesson}
          loading={opened?.video.videoId !== videoId}
          notice={
            uncaptioned && captionsFailed ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm text-muted-foreground" role="status">
                  {CAPTION_GAP_COPY[captionGap]}
                </p>
                <RereadButton
                  busy={rereading}
                  onRetry={retryCaptions}
                  variant="outline"
                />
              </div>
            ) : null
          }
          onOpenSettings={onOpenSettings}
          onPractise={practisePhrase}
          playDisabled={soundBlocked || adapter === null}
        />
      ) : mainView === 'dictation' ? (
        segments.length === 0 ? (
          <div className="flex flex-col items-start gap-2 px-4 py-3">
            <p className="font-bold text-destructive" role="alert">
              {captionsFailed
                ? 'Nghe chép cần phụ đề. Chưa tải được phụ đề của video này.'
                : 'Nghe chép cần phụ đề tiếng Anh. Video này không có.'}
            </p>
            {captionsFailed ? (
              <RereadButton
                busy={rereading}
                onRetry={retryCaptions}
                variant="outline"
              />
            ) : null}
          </div>
        ) : dictation.loaded && dictation.segment !== null && dictation.session !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className={PINNED_CARD} data-lookup-scope="">
            <DictationCard
              currentIndex={dictation.currentIndex}
              disabled={player.status !== 'ready'}
              draft={dictation.draft}
              entry={dictation.entry}
              hasPlayed={playedIds.has(dictation.segment.id)}
              summaryShown={dictation.complete && dictation.summary !== null}
              playing={segmentPlayer.playing}
              loading={segmentPlayer.loading}
              soundDisabled={soundBlocked}
              gapElsewhere={dictation.gapElsewhere}
              rate={dictation.session.rate}
              segment={dictation.segment}
              total={segments.length}
              translating={dictationTranslating}
              translation={dictationTranslation}
              onCheck={handleDictationCheck}
              onDraftChange={dictation.setDraft}
              onTypingChange={setFieldTyping}
              onNext={dictation.next}
              onPlay={handleDictationPlay}
              onStop={stopDictationPlayback}
              onPrevious={dictation.previous}
              onRateChange={handleDictationRateChange}
              onRetry={handleDictationRetry}
              onReveal={handleDictationReveal}
              onExplainSentence={
                explainDictationSegment !== null
                  ? (trigger) =>
                      openExplainForSentence(
                        explainDictationSegment.text,
                        trigger,
                      )
                  : undefined
              }
              onSkip={dictation.skip}
            />
            {dictation.complete && dictation.summary !== null ? (
              <DictationSummary
                summary={dictation.summary}
                onHome={onBack}
                onRestart={() => {
                  dictation.restart();
                  setPlayedIds(new Set());
                }}
              />
            ) : null}
            </div>
            <div className={LIST_UNDER_CARD} data-sentence-scroll="">
              <SentenceList
                concealed
                checkedIds={queueIds.checked}
                currentIndex={dictation.currentIndex}
                revealedIds={queueIds.revealed}
                segments={segments}
                skippedIds={queueIds.skipped}
                onPlay={playDictationRow}
                playDisabled={player.status !== 'ready' || soundBlocked}
                transcriptStyle={transcriptStyle}
              />
            </div>
          </div>
        ) : (
          <p className="px-4 py-3 text-sm font-bold text-muted-foreground">
            Đang tải câu chép…
          </p>
        )
      ) : (
        <>
          <XemTranscript
            activeIndex={activeIndex}
            activeViText={activeViText}
            autoScroll={player.status === 'ready' ? player.autoScroll : false}
            onPlay={seekToSegment}
            playDisabled={player.status !== 'ready' || soundBlocked}
            playing={playing}
            playerStatus={player.status}
            segments={segments}
            transcriptStyle={transcriptStyle}
            translations={vi.bySegmentId}
            videoSeen={videoSeen}
            watching={watching}
          />
        </>
      )}

      {videoSheetOpen ? (
        <VideoSheet
          autoNext={autoNextOn}
          name={barInfo?.name ?? 'Hàng chờ'}
          onAutoNext={setAutoNext}
          onClose={() => setVideoSheetOpen(false)}
          onPick={(next) => {
            recheckOnShutRef.current = false;
            steps.open(next);
          }}
          onStay={steps.cancel}
          place={barInfo?.place ?? ''}
          returnFocus={() =>
            document.querySelector<HTMLElement>('[data-bar-list]') ??
            titleRef.current
          }
          session={session}
          source={source}
          videoId={videoId}
        />
      ) : null}

      {sleepSheetOpen && watching ? (
        <SleepSheet
          onClose={() => setSleepSheetOpen(false)}
          returnFocus={() => sleepTriggerRef.current}
          timer={session.sleep}
        />
      ) : null}

      {quizSheetOpen && watching ? (
        <QuizSheet
          disabled={player.status !== 'ready' || soundBlocked}
          key={videoId}
          onAsk={askQuizFor}
          onClose={() => setQuizSheetOpen(false)}
          sentences={quizSentences}
          triggerRef={quizTriggerRef}
        />
      ) : null}

      {translationSheetOpen && watching ? (
        <TranslationSheet
          canClearCache={
            (vi.phase === 'ready' || vi.phase === 'error') &&
            vi.source !== 'ai'
          }
          copy={translationCopy}
          enText={heldWatchSegment?.text ?? null}
          onClearVideoCache={vi.clearVideoCache}
          onClose={() => setTranslationSheetOpen(false)}
          onRetry={vi.retry}
          triggerRef={translationTriggerRef}
          viText={heldViText}
        />
      ) : null}

      {lookupOpen && readyPlayer !== null && lookupEnabled ? (
        <LookupSheet
          initialText={lookupInitialText}
          lookup={lookupFn}
          onBtwCommand={
            btwAvailable
              ? (question) => {
                  setLookupOpen(false);
                  btw.openWith(question);
                  setBtwSheetOpen(true);
                }
              : null
          }
          onClose={() => {
            // Clearing the selection + dedup ref lets the same word
            // reopen the sheet on a later long-press (#183 review).
            window.getSelection()?.removeAllRanges();
            lastSelectionRef.current = '';
            setLookupOpen(false);
          }}
          storage={storage}
          triggerRef={lookupTriggerRef}
          ttsSettings={{
            aiTtsEnabled: readyPlayer.aiTtsEnabled,
            aiTtsVoice: readyPlayer.aiTtsVoice,
            aiTtsModel: readyPlayer.aiTtsModel,
            kittenTtsVoice: readyPlayer.kittenTtsVoice,
          }}
        />
      ) : null}

      {explainOpen && readyPlayer !== null ? (
        <ArticleExplainSheet
          sentence={explainSentenceText}
          onClose={closeExplainSheet}
          onLookup={
            lookupEnabled
              ? (sentence) => {
                  setExplainOpen(false);
                  setLookupInitialText(sentence);
                  setLookupOpen(true);
                }
              : undefined
          }
          onExplain={requestSentenceExplanation}
          storage={storage}
          triggerRef={explainTriggerRef}
          ttsSettings={{
            aiTtsEnabled: readyPlayer.aiTtsEnabled,
            aiTtsVoice: readyPlayer.aiTtsVoice,
            aiTtsModel: readyPlayer.aiTtsModel,
            kittenTtsVoice: readyPlayer.kittenTtsVoice,
          }}
        />
      ) : null}

      {btwSheetOpen && readyPlayer !== null ? (
        <BtwSheet
          canRiff={btw.canRiff}
          canVideo={btw.canVideo}
          conversation={btw.conversation}
          onClose={() => setBtwSheetOpen(false)}
          onContextChange={btw.setContext}
          onDraftChange={btw.setDraft}
          onNewChat={btw.newChat}
          onSend={btw.send}
          onStop={btw.stop}
          providerLabel={btwProviderLabel}
          triggerRef={btwTriggerRef}
          voice={btwVoice}
        />
      ) : null}

      {/* Floating corner button: edge taps are hard to hit on a phone,
          so this turns Focus off in one tap, lifted clear of the bottom
          edge and safe area (owner 2027-01-02). */}
      {hideChrome && !fullscreenStage ? (
        <Button
          aria-label="Thoát tập trung"
          className="absolute right-4 bottom-[calc(var(--safe-bottom)+1rem)] z-40 size-11 bg-background/90 shadow-md"
          data-focus-exit=""
          onClick={() => onFocusChange(false)}
          size="icon"
          type="button"
          variant="outline"
        >
          <Focus aria-hidden="true" className="size-5" />
        </Button>
      ) : null}

      {hideChrome && !fullscreenStage ? (
        <>
          <button
            aria-label="Hiện điều khiển ở mép trên"
            className="absolute inset-x-0 top-0 z-30 h-6 bg-transparent"
            data-focus-edge="top"
            onClick={onRevealFocus}
            type="button"
          />
          <button
            aria-label="Hiện điều khiển ở mép dưới"
            className="absolute inset-x-0 bottom-0 z-30 h-6 bg-transparent"
            data-focus-edge="bottom"
            onClick={onRevealFocus}
            type="button"
          />
        </>
      ) : null}

      <BattleCardDialog card={openedCard} onClose={() => setCardOpen(false)} />
      <BattlePageDialog
        onClose={game.dismissScripture}
        page={bossPage}
        portrait={
          bossPage?.bossId != null ? (
            <DictationGamePortrait
              portraitKey={dictationGamePortraitKeyForEntityId(bossPage.bossId)}
            />
          ) : null
        }
      />
    </main>
  );
}

const UNSTARTED = -1;
const PLAYING = 1;
const BUFFERING = 3;

const SLOW_LOAD_COPY = 'Video tải chậm. Thử lại?';

/** How long auto-next's reason for stopping stays over a fullscreen video. */
const STAGE_LINE_MS = 5_000;

/** A pass or a play that did not happen, with the way to try again. */
function PlaybackNotice({
  text,
  action,
  onAction,
  className,
}: {
  text: string;
  action: string;
  onAction: () => void;
  className: string;
}) {
  return (
    <div
      className={`mx-4 mb-2 flex shrink-0 items-center gap-2 rounded-lg border-2 border-foreground/30 bg-muted/60 px-2.5 py-1.5 ${className}`}
      role="status"
    >
      <p className="min-w-0 flex-1 text-xs leading-snug font-bold">{text}</p>
      <Button
        className="min-h-11 shrink-0 px-3 text-sm font-bold"
        onClick={onAction}
        type="button"
        variant="outline"
      >
        {action}
      </Button>
    </div>
  );
}

/** **Thử lại** for the captions reply; quiet beside **Chọn video khác**. */
function RereadButton({
  busy,
  onRetry,
  variant = 'ghost',
}: {
  busy: boolean;
  onRetry: () => void;
  variant?: 'ghost' | 'outline';
}) {
  return (
    <Button
      className="min-h-11 px-3 text-sm font-bold"
      disabled={busy}
      onClick={onRetry}
      type="button"
      variant={variant}
    >
      {busy ? 'Đang tải…' : 'Thử lại'}
    </Button>
  );
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <Button
      className="min-h-11 px-3"
      onClick={onRetry}
      type="button"
      variant="outline"
    >
      Thử lại
    </Button>
  );
}
