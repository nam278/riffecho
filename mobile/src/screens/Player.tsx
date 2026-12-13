/**
 * Player — Xem (#164) + Nghe chép (#165): sticky 16:9 video, mode row
 * (Xem / Luyện / Nghe chép, extension order). Watch shows the transcript
 * with highlight, tap-to-seek, auto-scroll and the EN overlay; dictation
 * shows the DictationCard (answer hidden until check/reveal) over one-pass
 * loop playback. Luyện lands in P2.
 */
import { useEffect, useRef, useState } from 'react';

import type { PracticeMode } from '@riff/lib/modes';
import type { RiffStorage } from '@riff/lib/storage';

import { DictationCard } from '@/screens/DictationCard';
import { DictationSummary } from '@/screens/DictationSummary';
import { useDictationSession } from '@/state/use-dictation';
import { useDictationPlayer } from '@/state/use-dictation-player';
import { usePlayerMount } from '@/state/use-player';
import { useWatchPlayer } from '@/state/use-watch';
import {
  shouldAutoScroll,
  shouldShowOverlay,
  videoWidthCss,
  watchMainView,
} from '@/state/watch';

type PlayerProps = {
  storage: RiffStorage;
  videoId: string;
  mode: PracticeMode;
  onBack: () => void;
  onModeChange: (mode: PracticeMode) => void;
};

function ChevronUpIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.5"
      viewBox="0 0 24 24"
      width="20"
    >
      <path d="m4 14 8-8 8 8" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.5"
      viewBox="0 0 24 24"
      width="20"
    >
      <path d="m4 10 8 8 8-8" />
    </svg>
  );
}

function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function PlayerScreen({
  storage,
  videoId,
  mode,
  onBack,
  onModeChange,
}: PlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [videoCollapsed, setVideoCollapsed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [pausedUntilMs, setPausedUntilMs] = useState(0);
  const [scrollNonce, setScrollNonce] = useState(0);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const player = usePlayerMount(storage, videoId, hostRef, retryNonce);
  const watching = mode === 'watch';
  const { segments, playing, activeIndex, adSuspected, seekToSegment } =
    useWatchPlayer(storage, videoId, player, watching);

  const adapter = player.status === 'ready' ? player.adapter : null;
  const dictationMode = mode === 'dictation';
  const dictationPlayer = useDictationPlayer(adapter, dictationMode);
  const preferredSegmentId =
    player.status === 'ready'
      ? (segments[player.resumeIndex]?.id ?? null)
      : null;
  const dictation = useDictationSession(
    storage,
    videoId,
    segments,
    preferredSegmentId,
    dictationMode,
  );
  const [playedSegmentId, setPlayedSegmentId] = useState<string | null>(null);

  // Changing the dictation sentence ends any running one-pass playback.
  const dictationSegmentId = dictation.segment?.id ?? null;
  const stopDictationPlayback = dictationPlayer.stop;
  useEffect(() => {
    stopDictationPlayback();
  }, [dictationSegmentId, stopDictationPlayback]);

  const handleDictationPlay = () => {
    const segment = dictation.segment;
    if (segment === null || dictation.session === null) return;
    setPlayedSegmentId(segment.id);
    dictationPlayer.playSegment(segment, dictation.session.rate);
  };

  const handleDictationRetry = () => {
    const segment = dictation.segment;
    const rate = dictation.session?.rate;
    dictation.retry();
    if (segment !== null && rate !== undefined) {
      setPlayedSegmentId(segment.id);
      dictationPlayer.playSegment(segment, rate);
    }
  };

  const handleDictationReveal = () => {
    dictationPlayer.stop();
    dictation.reveal();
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

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-2 px-3 py-2.5">
        <button
          aria-label="Quay lại"
          className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 font-black"
          onClick={onBack}
          type="button"
        >
          ←
        </button>
        <h1 className="min-w-0 flex-1 truncate font-black">{title}</h1>
        <button
          aria-label={videoCollapsed ? 'Mở rộng video' : 'Thu gọn video'}
          aria-pressed={videoCollapsed}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900"
          onClick={() => setVideoCollapsed((collapsed) => !collapsed)}
          type="button"
        >
          {videoCollapsed ? <ChevronDownIcon /> : <ChevronUpIcon />}
        </button>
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

      <div
        aria-label="Chế độ học"
        className="flex shrink-0 gap-1 border-b-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 p-1.5"
        role="group"
      >
        <ModeButton
          active={mode === 'watch'}
          label="Xem"
          onClick={() => onModeChange('watch')}
        />
        <ModeButton active={false} disabled label="Luyện" onClick={() => undefined} />
        <ModeButton
          active={mode === 'dictation'}
          label="Nghe chép"
          onClick={() => onModeChange('dictation')}
        />
      </div>

      {adSuspected ? (
        <p className="shrink-0 bg-amber-100 px-4 py-2 text-sm font-bold text-amber-900" role="status">
          Có thể đang quảng cáo — phụ đề tạm ẩn, phát hết quảng cáo sẽ hiện lại.
        </p>
      ) : null}

      {mainView === 'not-found' ? (
        <p className="px-4 py-3 font-bold text-red-700 dark:text-red-400" role="alert">
          Không tìm thấy video này trong thư viện. Quay lại Home và mở lại từ
          danh sách.
        </p>
      ) : mainView === 'load-failed' ? (
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-red-700 dark:text-red-400">
            Không đọc được dữ liệu video trên máy. Thử lại sau ít phút.
          </p>
          <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
        </div>
      ) : mainView === 'mount-failed' ? (
        <div className="flex flex-col items-start gap-2 px-4 py-3" role="alert">
          <p className="font-bold text-red-700 dark:text-red-400">
            Video không mở được ngay trong app
            {mountErrorCode !== null ? ` (mã ${mountErrorCode})` : ''}. Chủ video có
            thể không cho nhúng, hoặc mạng đang gián đoạn.
          </p>
          <div className="flex gap-2">
            <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
            <a
              className="rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 py-2 font-bold"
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
          <p className="font-bold text-red-700 dark:text-red-400">
            Phụ đề của video này trống. Thử tải lại phụ đề hoặc chọn video khác.
          </p>
          <RetryButton onRetry={() => setRetryNonce((n) => n + 1)} />
        </div>
      ) : mainView === 'dictation' ? (
        segments.length === 0 ? (
          <p className="px-4 py-3 font-bold text-red-700 dark:text-red-400" role="alert">
            Video này không có câu nào để chép.
          </p>
        ) : dictation.loaded && dictation.segment !== null && dictation.session !== null ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-3">
            <DictationCard
              currentIndex={dictation.currentIndex}
              disabled={player.status !== 'ready'}
              draft={dictation.draft}
              entry={dictation.entry}
              hasPlayed={playedSegmentId === dictation.segment.id}
              playing={dictationPlayer.playing}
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
        ) : (
          <p className="px-4 py-3 text-sm font-bold text-stone-600 dark:text-stone-400">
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
                  className={`flex w-full min-h-[44px] items-baseline gap-3 px-4 py-2.5 text-left ${
                    active ? 'bg-amber-200 font-bold dark:bg-amber-900' : ''
                  }`}
                  onClick={() => seekToSegment(index)}
                  ref={(node) => {
                    rowRefs.current[index] = node;
                  }}
                  type="button"
                >
                  <span className="shrink-0 text-xs font-black text-stone-500 dark:text-stone-400 tabular-nums">
                    {formatClock(segment.startMs)}
                  </span>
                  <span className="min-w-0">{segment.text}</span>
                </button>
              </li>
            );
          })}
          {segments.length === 0 ? (
            <li className="px-4 py-3 text-sm text-stone-600 dark:text-stone-400">Đang tải phụ đề…</li>
          ) : null}
        </ol>
      )}
    </main>
  );
}

function ModeButton({
  active,
  disabled = false,
  label,
  onClick,
}: {
  active: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={active}
      className={`min-h-[44px] flex-1 rounded-lg px-3 font-black ${
        active
          ? 'bg-stone-900 text-white dark:bg-amber-300 dark:text-stone-900'
          : 'bg-stone-100 dark:bg-stone-800'
      } ${disabled ? 'opacity-40' : ''}`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      className="min-h-[44px] rounded-lg border-2 border-stone-800 dark:border-stone-600 bg-white dark:bg-stone-900 px-3 font-bold"
      onClick={onRetry}
      type="button"
    >
      Thử lại
    </button>
  );
}
