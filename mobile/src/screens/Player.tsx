/**
 * Player — Xem (#164) + Nghe chép (#165) + Luyện (#172): sticky 16:9
 * video, mode row (Xem / Luyện / Nghe chép, extension order). Watch shows
 * the transcript with highlight, tap-to-seek, auto-scroll and the EN
 * overlay; dictation shows the DictationCard (answer hidden until
 * check/reveal); Luyện shows the one-sentence DrillCard (sample → record
 * → Máy nghe → Kiểm tra) — all over one-pass loop playback.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  ArrowLeft,
  Captions,
  ChevronDown,
  ChevronUp,
  Headphones,
  MonitorPlay,
} from 'lucide-react';

import { ModeToggle } from '@riff/components/ModeToggle';
import { Badge } from '@riff/components/ui/badge';
import { Button } from '@riff/components/ui/button';
import { Progress } from '@riff/components/ui/progress';
import {
  dictationCheckedIds,
  dictationRevealedIds,
  dictationSkippedIds,
  dictationWordCount,
  type DictationResult,
} from '@riff/lib/dictation';
import { formatTimeMs } from '@riff/lib/format';
import {
  PRACTICE_MODE_CAPABILITIES,
  type PracticeMode,
} from '@riff/lib/modes';
import type {
  Progress as StoredProgress,
  RiffStorage,
  VideoRecord,
} from '@riff/lib/storage';

import { onAppBackground } from '@/platform/app-lifecycle';
import type { PlayerAdapter } from '@/platform/player';
import { DictationCard } from '@/screens/DictationCard';
import { DictationSummary } from '@/screens/DictationSummary';
import { DrillCard } from '@/screens/DrillCard';
import { GameHud } from '@/screens/GameHud';
import { SentenceList } from '@/screens/SentenceList';
import {
  buildDrillCheckResult,
  drillCheckGate,
} from '@/state/drill-check';
import { dictationGameHudView } from '@/state/game-hud-view';
import { appendSegmentAttempt } from '@/state/progress-attempts';
import {
  useDictationSession,
  type DictationCheckedEvent,
} from '@/state/use-dictation';
import type { DictationGameView } from '@/state/use-dictation-game';
import { useDictationPlayer } from '@/state/use-dictation-player';
import { useLiveTranscript } from '@/state/use-live-transcript';
import { useLuyenSession } from '@/state/use-luyen';
import { usePlayerMount } from '@/state/use-player';
import { useRecorder } from '@/state/use-recorder';
import { useWatchPlayer } from '@/state/use-watch';
import {
  dictationPreferredSegmentId,
  shouldAutoScroll,
  shouldShowOverlay,
  videoWidthCss,
  watchMainView,
} from '@/state/watch';

type PlayerProps = {
  storage: RiffStorage;
  videoId: string;
  mode: PracticeMode;
  /** App-session game controller from AppShell (#174): shared counted set. */
  game: DictationGameView;
  onBack: () => void;
  onModeChange: (mode: PracticeMode) => void;
};

export function PlayerScreen({
  storage,
  videoId,
  mode,
  game,
  onBack,
  onModeChange,
}: PlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // Lazy init from the entry mode so practice screens never flash the
  // expanded video + tabs for one frame before the [mode] effect runs.
  const [videoCollapsed, setVideoCollapsed] = useState(() => mode !== 'watch');

  // Practice modes open with the mini video (spec §6.4/§6.5 focus mode).
  // While collapsed the mode tabs hide too (owner-directed in the layout
  // pass): expanding the video brings both back.
  useEffect(() => {
    setVideoCollapsed(mode !== 'watch');
  }, [mode]);
  const [retryNonce, setRetryNonce] = useState(0);
  const [pausedUntilMs, setPausedUntilMs] = useState(0);
  const [scrollNonce, setScrollNonce] = useState(0);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Shared progress for the Luyện sentence-list status chips and the
  // "Đã luyện" strip (attempts written by past practice; read-only here).
  const [storedProgress, setStoredProgress] =
    useState<StoredProgress | null>(null);
  // Distinguishes "no progress record" (loaded, null) from "load failed /
  // not yet loaded" — the Luyện strip hides instead of showing a false 0.
  const [progressLoaded, setProgressLoaded] = useState(false);

  const player = usePlayerMount(storage, videoId, hostRef, retryNonce);

  useEffect(() => {
    if (player.status !== 'ready') return;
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
  }, [player.status, storage, videoId]);

  const watching = mode === 'watch';
  const { segments, playing, activeIndex, adSuspected, seekToSegment } =
    useWatchPlayer(storage, videoId, player, watching);

  const adapter = player.status === 'ready' ? player.adapter : null;
  const dictationMode = mode === 'dictation';
  const luyenMode = mode === 'practice';
  const segmentPlayer = useDictationPlayer(adapter, dictationMode || luyenMode);

  // Tây Du Ký game (#174): the AppShell controller owns one counted set
  // shared by Nghe chép Kiểm tra and Luyện Kiểm tra for the app session.
  const handleGameChecked = useCallback(
    (event: DictationCheckedEvent) => {
      game.onChecked(event.videoId, event.segment.id, event.result);
    },
    [game.onChecked],
  );
  // Switching Xem → Nghe chép starts at the sentence being watched (§6.3);
  // the stored resume segment is only the fallback (see watch.ts helper).
  const lastWatchSegmentIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!watching || activeIndex < 0) return;
    const segment = segments[activeIndex];
    if (segment) lastWatchSegmentIdRef.current = segment.id;
  }, [watching, activeIndex, segments]);
  const preferredSegmentId =
    player.status === 'ready'
      ? dictationPreferredSegmentId({
          segments,
          watchSegmentId: lastWatchSegmentIdRef.current,
          resumeSegmentId: segments[player.resumeIndex]?.id ?? null,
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
  const [playedSegmentId, setPlayedSegmentId] = useState<string | null>(null);

  // Changing the dictation sentence ends any running one-pass playback.
  const dictationSegmentId = dictation.segment?.id ?? null;
  const stopDictationPlayback = segmentPlayer.stop;
  useEffect(() => {
    stopDictationPlayback();
  }, [dictationSegmentId, stopDictationPlayback]);

  // Background (ticket #167): pause the video, end any dictation pass and
  // flush the dictation save before the OS suspends the WebView. Nothing
  // auto-resumes when the app returns to the foreground.
  const adapterRef = useRef<PlayerAdapter | null>(null);
  adapterRef.current = adapter;
  const flushDictation = dictation.flush;
  useEffect(
    () =>
      onAppBackground(() => {
        adapterRef.current?.pause();
        stopDictationPlayback();
        flushDictation();
      }),
    [flushDictation, stopDictationPlayback],
  );

  // Luyện (#172): cursor + recorder + Máy nghe. The video pauses before
  // capture (never speaker bleed); the transcript session rides the take.
  const luyen = useLuyenSession(
    storage,
    videoId,
    segments,
    preferredSegmentId,
    luyenMode,
  );
  const live = useLiveTranscript(storage);
  const liveSupportedRef = useRef(false);
  liveSupportedRef.current = live.supported;
  const liveStartedRef = useRef(false);
  const recorder = useRecorder({
    pauseBeforeRecord: async () => {
      stopDictationPlayback();
      adapterRef.current?.pause();
    },
    onRecordingStart: (stream) => {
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
  recorderRef.current = recorder;
  const liveRef = useRef(live);
  liveRef.current = live;

  // Background mid-take: discard the in-progress recording/transcript; the
  // video pause + loop stop above still apply. Nothing auto-resumes.
  useEffect(
    () =>
      onAppBackground(() => {
        recorderRef.current.reset();
        liveStartedRef.current = false;
        void liveRef.current.resetSession();
      }),
    [],
  );

  const [luyenCheckResult, setLuyenCheckResult] =
    useState<DictationResult | null>(null);
  const luyenGate = drillCheckGate({
    hasTake: recorder.take !== null,
    hasTarget:
      luyen.segment !== null && dictationWordCount(luyen.segment.text) > 0,
    ready: live.ready,
    supported: live.supported,
    status: live.status,
    text: live.text,
  });

  // Changing the Luyện sentence (or leaving the mode) discards the take,
  // transcript and any shown diff, and ends sample playback.
  const luyenSegmentId = luyen.segment?.id ?? null;
  const prevLuyenSegmentRef = useRef<string | null>(null);
  useEffect(() => {
    if (!luyenMode || luyenSegmentId === null) return;
    const previous = prevLuyenSegmentRef.current;
    prevLuyenSegmentRef.current = luyenSegmentId;
    if (previous === null || previous === luyenSegmentId) return;
    stopDictationPlayback();
    recorderRef.current.reset();
    liveStartedRef.current = false;
    void liveRef.current.resetSession();
    setLuyenCheckResult(null);
  }, [luyenMode, luyenSegmentId, stopDictationPlayback]);
  const wasLuyenModeRef = useRef(false);
  useEffect(() => {
    if (wasLuyenModeRef.current && !luyenMode) {
      stopDictationPlayback();
      recorderRef.current.reset();
      liveStartedRef.current = false;
      void liveRef.current.resetSession();
      setLuyenCheckResult(null);
      prevLuyenSegmentRef.current = null;
    }
    wasLuyenModeRef.current = luyenMode;
  }, [luyenMode, stopDictationPlayback]);

  // Every finished take is one practiced attempt (extension parity for
  // the "Đã luyện" strip + list chips): append when a take appears.
  const prevTakeRef = useRef<unknown>(null);
  const recorderTake = recorder.take;
  useEffect(() => {
    if (recorderTake !== null && prevTakeRef.current === null) {
      const segment = luyen.segment;
      if (segment !== null) {
        void appendSegmentAttempt(storage, videoId, segment.id)
          .then((progress) => {
            setStoredProgress(progress);
            setProgressLoaded(true);
          })
          .catch(() => undefined);
      }
    }
    prevTakeRef.current = recorderTake;
  }, [luyen.segment, recorderTake, storage, videoId]);

  const handleLuyenPlaySample = () => {
    const segment = luyen.segment;
    if (segment === null) return;
    segmentPlayer.playSegment(segment, luyen.rate);
  };

  const handleStopPlayback = () => {
    stopDictationPlayback();
    if (recorderRef.current.isPlayingTake) {
      recorderRef.current.toggleTakePlayback();
    }
  };

  const handleStopRecord = () => {
    if (recorderRef.current.stage === 'recording') {
      void recorderRef.current.stop();
    } else {
      recorderRef.current.reset();
    }
  };

  const handleLuyenRetry = () => {
    recorderRef.current.reset();
    liveStartedRef.current = false;
    void liveRef.current.resetSession();
    setLuyenCheckResult(null);
  };

  const handleLuyenCheck = () => {
    const segment = luyen.segment;
    if (segment === null || !luyenGate.canCheck) return;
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
      game.onChecked(videoId, segment.id, result);
    }
  };

  const handleDictationPlay = () => {
    const segment = dictation.segment;
    if (segment === null || dictation.session === null) return;
    setPlayedSegmentId(segment.id);
    segmentPlayer.playSegment(segment, dictation.session.rate);
  };

  const handleDictationRetry = () => {
    const segment = dictation.segment;
    const rate = dictation.session?.rate;
    dictation.retry();
    if (segment !== null && rate !== undefined) {
      setPlayedSegmentId(segment.id);
      segmentPlayer.playSegment(segment, rate);
    }
  };

  const handleDictationReveal = () => {
    segmentPlayer.stop();
    dictation.reveal();
  };

  const handleDictationSelect = (index: number) => {
    const target = segments[index];
    if (!target) return;
    stopDictationPlayback();
    setPlayedSegmentId(null);
    dictation.select(target.id);
  };

  // Re-run the scroll check when the 3s touch pause expires, not just on
  // the next segment change.
  useEffect(() => {
    if (pausedUntilMs <= 0) return;
    const timer = setTimeout(
      () => setScrollNonce((n) => n + 1),
      Math.max(pausedUntilMs - Date.now(), 0),
    );
    return () => clearTimeout(timer);
  }, [pausedUntilMs]);

  useEffect(() => {
    if (!watching || player.status !== 'ready' || activeIndex < 0) return;
    if (
      !shouldAutoScroll({
        enabled: player.autoScroll,
        playing,
        nowMs: Date.now(),
        pausedUntilMs,
      })
    ) {
      return;
    }
    rowRefs.current[activeIndex]?.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    });
  }, [activeIndex, pausedUntilMs, player, playing, scrollNonce, watching]);

  const title =
    player.status === 'ready'
      ? player.video.title
      : player.status === 'not-found'
        ? 'Không tìm thấy video'
        : player.status === 'loading'
          ? 'Đang tải…'
          : 'Lỗi phát video';
  const activeSegment =
    activeIndex >= 0 ? segments[activeIndex] : undefined;
  const showOverlay =
    !videoCollapsed &&
    shouldShowOverlay({
      playerStatus: player.status,
      watching,
      adSuspected,
      hasActiveSegment: activeSegment !== undefined,
    });
  const mainView = watchMainView({
    playerStatus: player.status,
    watching,
    segmentCount: segments.length,
  });
  const mountErrorCode =
    player.status === 'mount-failed' ? player.code : null;

  const practicedCount = segments.reduce(
    (total, segment) =>
      total +
      ((storedProgress?.riffState[segment.id]?.attempts ?? 0) > 0 ? 1 : 0),
    0,
  );

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-3 py-2.5">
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
        <h1 className="min-w-0 flex-1 truncate font-black">{title}</h1>
        <Button
          aria-label={videoCollapsed ? 'Mở rộng video' : 'Thu gọn video'}
          aria-pressed={videoCollapsed}
          className="size-11 shrink-0"
          onClick={() => setVideoCollapsed((collapsed) => !collapsed)}
          size="icon"
          type="button"
          variant="outline"
        >
          {videoCollapsed ? (
            <ChevronDown aria-hidden="true" className="size-5" />
          ) : (
            <ChevronUp aria-hidden="true" className="size-5" />
          )}
        </Button>
      </header>

      {/* Wrapper owns the 16:9 box: the YouTube API replaces the host div
          with its iframe at mount, so aspect/size must live here (React
          keeps this node) and the iframe fills it via width/height 100%. */}
      <div
        className="relative mx-auto aspect-video shrink-0 overflow-hidden bg-black [&>iframe]:block [&>iframe]:h-full [&>iframe]:w-full"
        style={{
          width: videoWidthCss(videoCollapsed),
          // Explicit width + centered self/side margins: the thumb stays
          // centered in both states instead of hugging the left edge.
          alignSelf: 'center',
        }}
      >
        <div ref={hostRef} className="h-full w-full" />
        {showOverlay && activeSegment ? (
          <p className="pointer-events-none absolute inset-x-0 bottom-14 mx-auto w-fit max-w-[92%] rounded-lg bg-black/60 px-3 py-1.5 text-center text-sm font-bold text-white">
            {activeSegment.text}
          </p>
        ) : null}
      </div>

      {videoCollapsed ? null : (
        <div className="shrink-0 px-3 py-2">
          {/* Shared extension ModeToggle. The wrapper overrides keep the
              mobile ≥44pt targets (spec §10) and the full-width segmented
              layout that the desktop h-6 / w-fit control does not provide.
              Hidden while the video is collapsed (layout pass). */}
          <div className="[&_[data-slot='toggle-group']]:w-full [&_[data-slot='toggle-group-item']]:min-h-11 [&_[data-slot='toggle-group-item']]:min-w-0 [&_[data-slot='toggle-group-item']]:flex-1 [&_[data-slot='toggle-group-item']]:basis-0 [&_[data-slot='toggle-group-item']]:truncate [&_[data-slot='toggle-group-item']]:px-1">
            <ModeToggle mode={mode} onChange={onModeChange} />
          </div>
        </div>
      )}

      {player.status === 'ready' ? (
        <div className="shrink-0 px-3 pb-2">
          <VideoInfoStrip
            badge={PRACTICE_MODE_CAPABILITIES[mode].badge}
            icon={dictationMode ? 'headphones' : 'captions'}
            progress={
              dictationMode && dictation.summary !== null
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
            video={player.video}
          />
        </div>
      ) : null}

      {/* HUD only above the practice cards, like the extension footer:
          Xem never shows it. */}
      {(dictationMode || luyenMode) && game.enabled && game.profile !== null ? (
        <div className="shrink-0 px-3 pb-2">
          <GameHud
            view={dictationGameHudView(game.profile, game.reward)}
          />
        </div>
      ) : null}

      {adSuspected ? (
        <p className="shrink-0 bg-secondary px-4 py-2 text-sm font-bold text-secondary-foreground" role="status">
          Có thể đang quảng cáo — phụ đề tạm ẩn, phát hết quảng cáo sẽ hiện lại.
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
            Video không mở được ngay trong app
            {mountErrorCode !== null ? ` (mã ${mountErrorCode})` : ''}. Chủ video có
            thể không cho nhúng, hoặc mạng đang gián đoạn.
          </p>
          <div className="flex gap-2">
            <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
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
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-destructive">
            Phụ đề của video này trống. Thử tải lại phụ đề hoặc chọn video khác.
          </p>
          <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
        </div>
      ) : luyenMode ? (
        segments.length === 0 ? (
          <p className="px-4 py-3 font-bold text-destructive" role="alert">
            Video này không có câu nào để luyện.
          </p>
        ) : luyen.loaded && luyen.segment !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="max-h-[75%] min-h-0 shrink overflow-y-auto px-4 pt-3">
            <DrillCard
              bars={recorder.bars}
              checkGate={luyenGate}
              checkResult={luyenCheckResult}
              currentIndex={luyen.currentIndex}
              elapsedMs={recorder.elapsedMs}
              errorKind={recorder.errorKind}
              hasTake={recorder.take !== null}
              live={{
                engineLabel: live.engine === 'gemini' ? 'Gemini' : 'Trên máy',
                error: live.error,
                interim: live.interim,
                ready: live.ready,
                status: live.status,
                supported: live.supported,
                text: live.text,
              }}
              permission={recorder.permission}
              rate={luyen.rate}
              recorderStage={recorder.stage}
              samplePlaying={segmentPlayer.playing}
              segment={luyen.segment}
              takePlaying={recorder.isPlayingTake}
              total={segments.length}
              onCheck={handleLuyenCheck}
              onNext={luyen.next}
              onPlaySample={handleLuyenPlaySample}
              onPrevious={luyen.previous}
              onRateChange={luyen.setRate}
              onRecord={() => void recorder.start()}
              onRetry={handleLuyenRetry}
              onSkip={luyen.skip}
              onStopPlayback={handleStopPlayback}
              onStopRecord={handleStopRecord}
              onToggleTakePlayback={recorder.toggleTakePlayback}
            />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-3">
              <SentenceList
                currentIndex={luyen.currentIndex}
                progress={storedProgress}
                segments={segments}
                onSelect={(index) => luyen.select(index)}
              />
            </div>
          </div>
        ) : (
          <p className="px-4 py-3 text-sm font-bold text-muted-foreground">
            Đang tải câu luyện…
          </p>
        )
      ) : mainView === 'dictation' ? (
        segments.length === 0 ? (
          <p className="px-4 py-3 font-bold text-destructive" role="alert">
            Video này không có câu nào để chép.
          </p>
        ) : dictation.loaded && dictation.segment !== null && dictation.session !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex max-h-[75%] min-h-0 shrink flex-col gap-4 overflow-y-auto px-4 pt-3">
            <DictationCard
              currentIndex={dictation.currentIndex}
              disabled={player.status !== 'ready'}
              draft={dictation.draft}
              entry={dictation.entry}
              hasPlayed={playedSegmentId === dictation.segment.id}
              playing={segmentPlayer.playing}
              rate={dictation.session.rate}
              segment={dictation.segment}
              total={segments.length}
              onCheck={dictation.check}
              onDraftChange={dictation.setDraft}
              onNext={dictation.next}
              onPlay={handleDictationPlay}
              onPrevious={dictation.previous}
              onRateChange={dictation.setRate}
              onRetry={handleDictationRetry}
              onReveal={handleDictationReveal}
              onSkip={dictation.skip}
            />
            {dictation.complete && dictation.summary !== null ? (
              <DictationSummary
                summary={dictation.summary}
                onHome={onBack}
                onRestart={() => {
                  dictation.restart();
                  setPlayedSegmentId(null);
                }}
              />
            ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-3">
              <SentenceList
                concealed
                checkedIds={dictationCheckedIds(dictation.session)}
                currentIndex={dictation.currentIndex}
                revealedIds={dictationRevealedIds(dictation.session)}
                segments={segments}
                skippedIds={dictationSkippedIds(dictation.session)}
                onSelect={handleDictationSelect}
              />
            </div>
          </div>
        ) : (
          <p className="px-4 py-3 text-sm font-bold text-muted-foreground">
            Đang tải câu chép…
          </p>
        )
      ) : (
        <ol
          aria-label="Transcript"
          className="min-h-0 flex-1 overflow-y-auto py-1"
          onPointerDown={() => setPausedUntilMs(Date.now() + 3_000)}
        >
          {segments.map((segment, index) => {
            const active = index === activeIndex;
            return (
              <li key={segment.id}>
                <button
                  aria-current={active ? 'true' : undefined}
                  className={`flex w-full min-h-[44px] items-baseline gap-3 border-2 border-transparent px-4 py-2.5 text-left ${
                    active
                      ? 'comic-shadow-sm border-foreground bg-secondary/70 font-bold'
                      : ''
                  }`}
                  onClick={() => seekToSegment(index)}
                  ref={(node) => {
                    rowRefs.current[index] = node;
                  }}
                  type="button"
                >
                  <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                    {formatTimeMs(segment.startMs)}
                  </span>
                  <span className="min-w-0">{segment.text}</span>
                </button>
              </li>
            );
          })}
          {segments.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">Đang tải phụ đề…</li>
          ) : null}
        </ol>
      )}
    </main>
  );
}

/**
 * Mobile adaptation of the extension's VideoHeader strip
 * (`features/session/components/VideoHeader.tsx`): comic-panel with thumb,
 * channel · duration, mode badge, and the dictation progress row. The title
 * line is omitted here because the player header row already shows it.
 */
function VideoInfoStrip({
  badge,
  icon,
  progress,
  video,
}: {
  badge: string;
  /** Extension header-progress icon: Headphones (Nghe chép) / Captions (Luyện). */
  icon: 'captions' | 'headphones';
  progress: { label: string; total: number; value: number } | null;
  video: VideoRecord;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    setImageFailed(false);
  }, [video.thumbnailUrl]);

  const percent =
    progress !== null && progress.total > 0
      ? Math.round((progress.value / progress.total) * 100)
      : 0;

  return (
    <section className="comic-panel p-2.5">
      <div className="flex items-start gap-2.5">
        <div className="relative h-9 w-16 shrink-0 overflow-hidden rounded-md border-2 border-foreground bg-accent">
          {video.thumbnailUrl && !imageFailed ? (
            <img
              alt=""
              className="size-full object-cover"
              onError={() => setImageFailed(true)}
              referrerPolicy="no-referrer"
              src={video.thumbnailUrl}
            />
          ) : (
            <span className="grid size-full place-items-center">
              <MonitorPlay aria-hidden="true" className="size-5" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-muted-foreground">
            {video.channel || 'Chưa có thông tin kênh'}
            {video.durationMs > 0 ? ` · ${formatTimeMs(video.durationMs)}` : ''}
          </p>
        </div>
        {badge !== '—' ? (
          <Badge
            className="comic-shadow-sm shrink-0 border-2 border-foreground bg-secondary text-[11px] font-black"
            variant="secondary"
          >
            {badge}
          </Badge>
        ) : null}
      </div>

      {progress !== null ? (
        <div className="mt-2 flex items-center gap-2">
          {icon === 'captions' ? (
            <Captions aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <Headphones aria-hidden="true" className="size-3.5 shrink-0" />
          )}
          <Progress
            aria-label={`${progress.label} ${progress.value} trên ${progress.total} câu`}
            className="min-w-0 flex-1 gap-0 [&_[data-slot=progress-track]]:h-2.5 [&_[data-slot=progress-track]]:rounded-full [&_[data-slot=progress-track]]:border-2 [&_[data-slot=progress-track]]:border-foreground [&_[data-slot=progress-track]]:bg-muted [&_[data-slot=progress-indicator]]:bg-primary"
            max={100}
            value={percent}
          />
          <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
            {progress.label} {progress.value}/{progress.total}
          </span>
        </div>
      ) : null}
    </section>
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
