import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { LoopAction, LoopPhase, LoopStopReason } from '@riff/lib/loop';
import type { Segment } from '@riff/lib/messages';
import { parseYouTubeUrl } from '@riff/lib/youtube';
import { loadCaptions } from '@/platform/captions';
import { createLoopRunner, type LoopRunner } from '@/platform/loop-runner';
import { nativeFetch } from '@/platform/native-http';
import { isTimeJump, type PlayerAdapter } from '@/platform/player';
import { mobileStorage } from '@/platform/storage';
import { mountYouTubePlayer, YouTubeMountError } from '@/platform/youtube-player';
import { CaptionBench } from './CaptionBench';
import { spikeReduce, type SpikeState } from './spike-state';

const JUMP_TOLERANCE_MS = 1_500;
const DURATION_CHANGE_MS = 1_000;

function formatTime(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function SpikeScreen() {
  const [state, dispatch] = useReducer(spikeReduce, {
    status: 'idle',
  } satisfies SpikeState);
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [loopMessage, setLoopMessage] = useState<string | null>(null);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [phase, setPhase] = useState<LoopPhase>('idle');

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<PlayerAdapter | null>(null);
  const runnerRef = useRef<LoopRunner | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameAtRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const lastDurationRef = useRef<number | null>(null);
  const segmentRef = useRef<Segment | null>(null);
  const loadRequestRef = useRef(0);
  const frameRef = useRef<(now: number) => void>(() => {});

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const applyAction = useCallback(
    (action: LoopAction, adapter: PlayerAdapter) => {
      switch (action.type) {
        case 'seek':
          adapter.seekTo(action.toMs);
          break;
        case 'play':
          void adapter.play().catch(() => setPlayerError('Không phát được video'));
          break;
        case 'pause': {
          const time = adapter.getTimeMs();
          const segment = segmentRef.current;
          if (segment) setDriftMs(time - segment.endMs);
          adapter.pause();
          break;
        }
        case 'gap':
          setPhase('gap');
          break;
        case 'done':
          setPhase('done');
          cancelRaf();
          break;
      }
    },
    [cancelRaf],
  );

  const stopLoop = useCallback(
    (reason: LoopStopReason) => {
      runnerRef.current?.stop(reason);
      cancelRaf();
      setPhase(runnerRef.current?.getState()?.phase ?? 'idle');
    },
    [cancelRaf],
  );

  const frame = (now: number): void => {
    const adapter = playerRef.current;
    const runner = runnerRef.current;
    if (!adapter || !runner) return;

    const frameMs =
      lastFrameAtRef.current === null ? undefined : now - lastFrameAtRef.current;
    lastFrameAtRef.current = now;

    const time = adapter.getTimeMs();
    if (isTimeJump(lastTimeRef.current, time, JUMP_TOLERANCE_MS)) {
      lastTimeRef.current = time;
      runner.stop('ad');
      adapter.pause();
      cancelRaf();
      setPhase('idle');
      setLoopMessage('Có thể đang quảng cáo — bấm Loop lại');
      return;
    }
    lastTimeRef.current = time;

    const duration = adapter.getDurationMs();
    const previousDuration = lastDurationRef.current;
    if (
      previousDuration !== null &&
      previousDuration > 0 &&
      duration > 0 &&
      Math.abs(duration - previousDuration) > DURATION_CHANGE_MS
    ) {
      runner.stop('video-changed');
      adapter.pause();
      cancelRaf();
      setPhase('idle');
      setLoopMessage('Thời lượng video đổi — dừng loop');
      return;
    }
    lastDurationRef.current = duration;

    runner.tick(now, time, frameMs);
    const loopState = runner.getState();
    setPhase(loopState?.phase ?? 'idle');
    if (!loopState || loopState.phase === 'idle' || loopState.phase === 'done') {
      cancelRaf();
      return;
    }

    rafRef.current = requestAnimationFrame((next) => frameRef.current(next));
  };

  useEffect(() => {
    frameRef.current = frame;
  });

  const readyVideoId = state.status === 'ready' ? state.video.videoId : null;

  useEffect(() => {
    if (!readyVideoId || !hostRef.current) return;

    let disposed = false;
    let adapter: PlayerAdapter | null = null;
    let offError: (() => void) | null = null;
    setPlayerError(null);

    void mountYouTubePlayer(hostRef.current, readyVideoId)
      .then((mounted) => {
        if (disposed) {
          mounted.destroy();
          return;
        }
        adapter = mounted;
        playerRef.current = mounted;
        offError = mounted.onError((code) => {
          if (code === 101 || code === 150) {
            setPlayerError('Video không cho nhúng');
          } else if (code === 2 || code === 5 || code === 100) {
            setPlayerError('Không phát được video');
          } else {
            setPlayerError(`Lỗi player ${code}`);
          }
        });
      })
      .catch((error: unknown) => {
        if (disposed) return;
        const code = error instanceof YouTubeMountError ? error.code : null;
        if (code === 101 || code === 150) {
          setPlayerError('Video không cho nhúng');
        } else if (code === 2 || code === 5 || code === 100) {
          setPlayerError('Không phát được video');
        } else if (code === 153) {
          setPlayerError('Origin bị YouTube chặn');
        } else {
          setPlayerError(
            error instanceof Error ? error.message : 'Không mount được player',
          );
        }
      });

    return () => {
      disposed = true;
      offError?.();
      runnerRef.current?.stop('user');
      runnerRef.current = null;
      cancelRaf();
      adapter?.destroy();
      if (playerRef.current === adapter) playerRef.current = null;
    };
  }, [readyVideoId, cancelRaf]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden' || !runnerRef.current) return;
      runnerRef.current.stop('hidden');
      playerRef.current?.pause();
      cancelRaf();
      setPhase('idle');
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [cancelRaf]);

  async function load(): Promise<void> {
    const parsed = parseYouTubeUrl(url);
    if (!parsed) {
      setUrlError('URL YouTube không hợp lệ');
      return;
    }

    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    setUrlError(null);
    setPlayerError(null);
    setLoopMessage(null);
    setDriftMs(null);
    setPhase('idle');
    dispatch({ type: 'load', videoId: parsed.videoId });

    const started = performance.now();
    try {
      const result = await loadCaptions(parsed.videoId, {
        fetchImpl: nativeFetch,
        getVideo: (videoId) => mobileStorage.getVideo(videoId),
        putVideo: (video) => mobileStorage.putVideo(video),
      });
      if (requestId !== loadRequestRef.current) return;
      if (result.ok) {
        dispatch({
          type: 'success',
          video: result.video,
          cached: result.cached,
          elapsedMs: Math.round(performance.now() - started),
        });
      } else {
        dispatch({ type: 'failure', reason: result.reason });
      }
    } catch (error) {
      if (requestId !== loadRequestRef.current) return;
      dispatch({
        type: 'failure',
        reason: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  function play(): void {
    const adapter = playerRef.current;
    if (!adapter) {
      setPlayerError('Chưa mount được player');
      return;
    }
    setPlayerError(null);
    void adapter.play().catch(() => setPlayerError('Không phát được video'));
  }

  function stop(): void {
    stopLoop('user');
    playerRef.current?.pause();
  }

  function startLoop(segment: Segment): void {
    const adapter = playerRef.current;
    if (!adapter) {
      setLoopMessage('Chưa mount được player');
      return;
    }

    runnerRef.current?.stop('user');
    cancelRaf();
    segmentRef.current = segment;
    setDriftMs(null);
    setLoopMessage(null);
    lastFrameAtRef.current = null;
    lastTimeRef.current = adapter.getTimeMs();
    lastDurationRef.current = adapter.getDurationMs();

    const runner = createLoopRunner((action) => applyAction(action, adapter));
    runnerRef.current = runner;
    runner.start({
      startMs: segment.startMs,
      endMs: segment.endMs,
      repeats: 1,
      gapMs: 0,
    });
    setPhase(runner.getState()?.phase ?? 'idle');
    rafRef.current = requestAnimationFrame((now) => frameRef.current(now));
  }

  const segments = state.status === 'ready' ? state.video.transcript.segments : [];

  return (
    <main className="mx-auto flex min-h-full max-w-2xl flex-col gap-3 p-4">
      <header>
        <h1 className="text-xl font-bold">RiffEcho Mobile — P0</h1>
        <p className="text-sm text-neutral-600">
          Spike: caption, player, loop, storage. Không phải UI sản phẩm.
        </p>
      </header>

      <section>
        <label className="text-xs font-medium" htmlFor="spike-url">
          URL YouTube
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="spike-url"
            className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1.5 text-sm"
            placeholder="https://www.youtube.com/watch?v=..."
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button
            className="rounded bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
            onClick={() => void load()}
            disabled={state.status === 'loading'}
          >
            Tải
          </button>
        </div>
        {urlError && <p className="mt-1 text-xs text-red-600">{urlError}</p>}
      </section>

      {state.status === 'loading' && (
        <p className="text-sm text-neutral-600">Đang tải caption…</p>
      )}

      {state.status === 'error' && (
        <p className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">
          Lỗi: {state.reason}
        </p>
      )}

      {state.status === 'ready' && (
        <>
          <section className="rounded-lg border border-neutral-300 p-3">
            <p className="font-medium">{state.video.title}</p>
            <p className="text-xs text-neutral-500">
              {state.video.channel} · {segments.length} câu
              {state.cached ? ' · cache' : ''} · {state.elapsedMs}ms
            </p>
            <div
              ref={hostRef}
              className="mt-2 aspect-video w-full overflow-hidden bg-black"
            />
            {playerError && (
              <p className="mt-1 text-xs text-red-600">{playerError}</p>
            )}
            <div className="mt-2 flex gap-2">
              <button
                className="rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white"
                onClick={play}
              >
                Phát
              </button>
              <button
                className="rounded border border-neutral-300 px-3 py-1.5 text-xs"
                onClick={stop}
              >
                Dừng
              </button>
              <span className="ml-auto self-center text-xs text-neutral-600">
                phase: {phase} · drift:{' '}
                {driftMs === null ? '—' : `${driftMs}ms`}
              </span>
            </div>
            {loopMessage && (
              <p className="mt-1 text-xs text-amber-700">{loopMessage}</p>
            )}
          </section>

          <section>
            <h2 className="text-sm font-semibold">Câu đầu</h2>
            <ul className="mt-1">
              {segments.slice(0, 5).map((segment) => (
                <li
                  key={segment.id}
                  className="flex items-start justify-between gap-2 border-b border-neutral-200 py-1 text-sm"
                >
                  <span className="min-w-0">
                    <span className="mr-1 text-xs text-neutral-500">
                      {formatTime(segment.startMs)}
                    </span>
                    {segment.text}
                  </span>
                  <button
                    className="shrink-0 rounded border border-neutral-300 px-2 py-0.5 text-xs"
                    onClick={() => startLoop(segment)}
                  >
                    Loop
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <CaptionBench />
        </>
      )}
    </main>
  );
}
