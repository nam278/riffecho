import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { LoopAction, LoopPhase, LoopStopReason } from '@riff/lib/loop';
import type { Segment } from '@riff/lib/messages';
import { parseYouTubeUrl } from '@riff/lib/youtube';
import { loadCaptions } from '@/platform/captions';
import { createLoopRunner, type LoopRunner } from '@/platform/loop-runner';
import { nativeFetch } from '@/platform/native-http';
import type { PlayerAdapter } from '@/platform/player';
import { mobileStorage } from '@/platform/storage';
import { mountYouTubePlayer, YouTubeMountError } from '@/platform/youtube-player';
import { percentile } from './caption-bench';
import { CaptionBench } from './CaptionBench';
import { spikeReduce, type SpikeState } from './spike-state';
import { isTimeJump } from './time-jump';

const JUMP_TOLERANCE_MS = 1_500;
const DURATION_CHANGE_MS = 1_000;
const INITIAL_URL = import.meta.env.VITE_SPIKE_URL ?? '';
const AUTO_LOOP_RAW = import.meta.env.VITE_SPIKE_AUTOLOOP as string | undefined;
const AUTO_LOOP_INDEX = AUTO_LOOP_RAW ? Number(AUTO_LOOP_RAW) : Number.NaN;
const AUTO_LOOP = Number.isInteger(AUTO_LOOP_INDEX) && AUTO_LOOP_INDEX >= 0;
const BENCH_URLS = String(import.meta.env.VITE_SPIKE_BENCH_URLS ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)
  .join('\n');
const LOOP_RUNS = Math.max(
  1,
  Math.floor(Number(import.meta.env.VITE_SPIKE_LOOP_RUNS) || 1),
);
const LOOP_BENCH = AUTO_LOOP && LOOP_RUNS > 1;
const MATRIX_RAW = import.meta.env.VITE_SPIKE_LOOP_MATRIX as string | undefined;
const MATRIX = MATRIX_RAW === '1' || MATRIX_RAW === 'true';
const MATRIX_RATES = [0.75, 1, 1.25];
const MATRIX_SEGMENTS = 10;
const MATRIX_RUNS = 5;
const MATRIX_RIFF_MS = 4_000;

type OriginMode = 'app' | 'omit' | 'youtube';

const ORIGIN_MODES: OriginMode[] = ['app', 'omit', 'youtube'];
const INITIAL_ORIGIN_RAW = import.meta.env.VITE_SPIKE_ORIGIN as
  | OriginMode
  | undefined;
const INITIAL_ORIGIN =
  INITIAL_ORIGIN_RAW && ORIGIN_MODES.includes(INITIAL_ORIGIN_RAW)
    ? INITIAL_ORIGIN_RAW
    : 'app';

function originForMode(mode: OriginMode): string | null {
  if (mode === 'omit') return null;
  if (mode === 'youtube') return 'https://www.youtube.com';
  return window.location.origin;
}

function formatTime(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function median(values: number[]): number {
  return percentile(values, 50);
}

export function SpikeScreen() {
  const [state, dispatch] = useReducer(spikeReduce, {
    status: 'idle',
  } satisfies SpikeState);
  const [url, setUrl] = useState(INITIAL_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [loopMessage, setLoopMessage] = useState<string | null>(null);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [phase, setPhase] = useState<LoopPhase>('idle');
  const [playerReady, setPlayerReady] = useState(false);
  const [originMode, setOriginMode] = useState<OriginMode>(INITIAL_ORIGIN);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<PlayerAdapter | null>(null);
  const runnerRef = useRef<LoopRunner | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameAtRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const lastDurationRef = useRef<number | null>(null);
  const segmentRef = useRef<Segment | null>(null);
  const loopStartedAtRef = useRef(0);
  const loadRequestRef = useRef(0);
  const autoLoadedRef = useRef(false);
  const autoLoopedRef = useRef(false);
  const lastDriftRef = useRef<number | null>(null);
  const driftsRef = useRef<number[]>([]);
  const runCountRef = useRef(0);
  const restartRef = useRef<() => void>(() => {});
  const matrixQueueRef = useRef<Array<{ segment: Segment; rate: number }>>([]);
  const matrixCurrentRef = useRef<{ segment: Segment; rate: number } | null>(
    null,
  );
  const matrixSamplesRef = useRef<Array<{ rate: number; drift: number }>>([]);
  const advanceRef = useRef<() => void>(() => {});
  const [matrixDone, setMatrixDone] = useState(false);
  const armedRef = useRef(false);
  const waitingSeekRef = useRef(false);
  const stoppingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const lastUiAtRef = useRef(0);
  const frameRef = useRef<(now: number) => void>(() => {});

  const cancelRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const cancelTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cancelAll = useCallback(() => {
    cancelRaf();
    cancelTimers();
  }, [cancelRaf, cancelTimers]);

  const schedule = useCallback((fn: () => void) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      fn();
    }, 250);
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
          const naturalEnd = runnerRef.current?.getState()?.phase === 'playing';
          if (segment && naturalEnd && !stoppingRef.current) {
            const drift = time - segment.endMs;
            lastDriftRef.current = drift;
            setDriftMs(drift);
          }
          adapter.pause();
          break;
        }
        case 'gap':
          setPhase('gap');
          break;
        case 'done': {
          setPhase('done');
          cancelRaf();
          if (MATRIX && matrixCurrentRef.current) {
            if (lastDriftRef.current !== null) {
              matrixSamplesRef.current.push({
                rate: matrixCurrentRef.current.rate,
                drift: lastDriftRef.current,
              });
            }
            runCountRef.current += 1;
            schedule(() => advanceRef.current());
            break;
          }
          if (lastDriftRef.current !== null) {
            driftsRef.current.push(lastDriftRef.current);
          }
          runCountRef.current += 1;
          if (LOOP_BENCH && runCountRef.current < LOOP_RUNS) {
            schedule(() => restartRef.current());
          }
          break;
        }
      }
    },
    [cancelRaf, schedule],
  );

  const stopLoop = useCallback(
    (reason: LoopStopReason) => {
      stoppingRef.current = true;
      runnerRef.current?.stop(reason);
      stoppingRef.current = false;
      cancelAll();
      setPhase(runnerRef.current?.getState()?.phase ?? 'idle');
    },
    [cancelAll],
  );

  const frame = (now: number): void => {
    const adapter = playerRef.current;
    const runner = runnerRef.current;
    if (!adapter || !runner) return;

    // The first tick only arms the runner (seek lead + play); never let the
    // stale pre-seek position be read as the end of the pass.
    if (!armedRef.current) {
      armedRef.current = true;
      lastFrameAtRef.current = now;
      const time = adapter.getTimeMs();
      lastTimeRef.current = time;
      setCurrentTimeMs(time);
      runner.tick(now, time, undefined);
      const phaseAfterArm = runner.getState()?.phase;
      setPhase(phaseAfterArm ?? 'idle');
      if (phaseAfterArm === 'idle' || phaseAfterArm === 'done') return;
      rafRef.current = requestAnimationFrame((next) => frameRef.current(next));
      return;
    }

    const frameMs =
      lastFrameAtRef.current === null ? undefined : now - lastFrameAtRef.current;
    lastFrameAtRef.current = now;

    const time = adapter.getTimeMs();
    if (now - lastUiAtRef.current > 500) {
      lastUiAtRef.current = now;
      setCurrentTimeMs(time);
    }

    // Wait for the seek to land inside the riff before judging the pass.
    if (waitingSeekRef.current) {
      const target = segmentRef.current?.startMs ?? 0;
      const settled = Math.abs(time - target) <= 750;
      if (!settled && now - loopStartedAtRef.current < 3_000) {
        lastTimeRef.current = time;
        rafRef.current = requestAnimationFrame((next) => frameRef.current(next));
        return;
      }
      waitingSeekRef.current = false;
    }

    const inStartGrace = now - loopStartedAtRef.current < 1_500;
    if (!inStartGrace && isTimeJump(lastTimeRef.current, time, JUMP_TOLERANCE_MS)) {
      lastTimeRef.current = time;
      stopLoop('ad');
      setLoopMessage('Có thể đang quảng cáo — bấm Loop lại');
      return;
    }
    lastTimeRef.current = time;

    const duration = adapter.getDurationMs();
    const previousDuration = lastDurationRef.current;
    if (
      !inStartGrace &&
      previousDuration !== null &&
      previousDuration > 0 &&
      duration > 0 &&
      Math.abs(duration - previousDuration) > DURATION_CHANGE_MS
    ) {
      stopLoop('video-changed');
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

  useEffect(() => {
    if (!playerReady) return;
    const id = window.setInterval(() => {
      const adapter = playerRef.current;
      if (adapter) setCurrentTimeMs(adapter.getTimeMs());
    }, 500);
    return () => window.clearInterval(id);
  }, [playerReady]);

  const readyVideoId = state.status === 'ready' ? state.video.videoId : null;

  useEffect(() => {
    if (!readyVideoId || !hostRef.current) return;

    let disposed = false;
    let adapter: PlayerAdapter | null = null;
    let offError: (() => void) | null = null;
    const mountHost = document.createElement('div');
    mountHost.className = 'h-full w-full';
    hostRef.current.appendChild(mountHost);
    setPlayerError(null);

    void mountYouTubePlayer(mountHost, readyVideoId, {
      origin: originForMode(originMode),
    })
      .then((mounted) => {
        if (disposed) {
          mounted.destroy();
          return;
        }
        adapter = mounted;
        playerRef.current = mounted;
        setPlayerReady(true);
        offError = mounted.onError((code) => {
          if (code === 101 || code === 150) {
            setPlayerError('Video không cho nhúng');
          } else if (code === 2 || code === 5 || code === 100) {
            setPlayerError('Không phát được video');
          } else if (code === 153) {
            setPlayerError('Origin bị YouTube chặn');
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
      stoppingRef.current = true;
      runnerRef.current?.stop('user');
      stoppingRef.current = false;
      runnerRef.current = null;
      cancelAll();
      adapter?.destroy();
      mountHost.remove();
      if (playerRef.current === adapter) playerRef.current = null;
      setPlayerReady(false);
    };
  }, [readyVideoId, originMode, cancelAll]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden' || !runnerRef.current) return;
      stopLoop('hidden');
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [stopLoop]);

  useEffect(() => {
    if (!INITIAL_URL || autoLoadedRef.current) return;
    autoLoadedRef.current = true;
    void load();
  });

  useEffect(() => {
    if (!AUTO_LOOP || !playerReady || state.status !== 'ready') return;
    if (autoLoopedRef.current) return;
    const segment = state.video.transcript.segments[AUTO_LOOP_INDEX];
    if (!segment) return;
    autoLoopedRef.current = true;
    driftsRef.current = [];
    runCountRef.current = 0;
    startLoop(segment);
  });

  restartRef.current = () => {
    const segment = segmentRef.current;
    if (segment) startLoop(segment);
  };

  function advanceMatrix(): void {
    const next = matrixQueueRef.current.shift();
    if (!next) {
      setMatrixDone(true);
      setLoopMessage('Matrix xong');
      return;
    }
    matrixCurrentRef.current = next;
    startLoop(next.segment, next.rate);
  }

  advanceRef.current = advanceMatrix;

  useEffect(() => {
    if (!MATRIX || !playerReady || state.status !== 'ready') return;
    if (autoLoopedRef.current) return;
    autoLoopedRef.current = true;

    const queue: Array<{ segment: Segment; rate: number }> = [];
    for (const rate of MATRIX_RATES) {
      for (let index = 0; index < MATRIX_SEGMENTS; index += 1) {
        const startMs = 10_000 + index * 10_000;
        const segment: Segment = {
          id: `spike-${index}`,
          startMs,
          endMs: startMs + MATRIX_RIFF_MS,
          text: '',
        };
        for (let run = 0; run < MATRIX_RUNS; run += 1) {
          queue.push({ rate, segment });
        }
      }
    }
    matrixQueueRef.current = queue;
    matrixSamplesRef.current = [];
    setMatrixDone(false);
    advanceRef.current();
  });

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

  function startLoop(segment: Segment, rate = 1): void {
    const adapter = playerRef.current;
    if (!adapter) {
      setLoopMessage('Chưa mount được player');
      return;
    }

    stoppingRef.current = true;
    runnerRef.current?.stop('user');
    stoppingRef.current = false;
    cancelAll();
    adapter.setRate(rate);
    segmentRef.current = segment;
    lastDriftRef.current = null;
    setDriftMs(null);
    setLoopMessage(null);
    lastFrameAtRef.current = null;
    lastTimeRef.current = adapter.getTimeMs();
    lastDurationRef.current = adapter.getDurationMs();
    loopStartedAtRef.current = performance.now();
    armedRef.current = false;
    waitingSeekRef.current = true;

    const runner = createLoopRunner((action) => applyAction(action, adapter));
    runnerRef.current = runner;
    runner.start({
      startMs: segment.startMs,
      endMs: segment.endMs,
      repeats: 1,
      gapMs: 0,
      rate,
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

      {BENCH_URLS && <CaptionBench initialText={BENCH_URLS} autoRun />}

      {!BENCH_URLS && (
        <>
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
              className="mt-2 aspect-video w-full overflow-hidden bg-black [&_iframe]:h-full [&_iframe]:w-full"
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-neutral-600">
              Origin
              <select
                className="rounded border border-neutral-300 px-2 py-1"
                value={originMode}
                onChange={(event) =>
                  setOriginMode(event.target.value as OriginMode)
                }
              >
                <option value="app">app ({window.location.origin})</option>
                <option value="omit">bỏ trống</option>
                <option value="youtube">https://www.youtube.com</option>
              </select>
            </label>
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
                {driftMs === null ? '—' : `${driftMs}ms`} · time{' '}
                {(currentTimeMs / 1000).toFixed(2)}s
                {LOOP_BENCH && (
                  <>
                    {' '}
                    · runs {Math.min(runCountRef.current, LOOP_RUNS)}/
                    {LOOP_RUNS} · median{' '}
                    {Math.round(median(driftsRef.current))}ms · p95{' '}
                    {Math.round(percentile(driftsRef.current, 95))}ms
                  </>
                )}
              </span>
            </div>
            {loopMessage && (
              <p className="mt-1 text-xs text-amber-700">{loopMessage}</p>
            )}
            {LOOP_BENCH && (
              <p className="mt-1 break-all text-[10px] text-neutral-500">
                {driftsRef.current.join(', ')}
              </p>
            )}
            {MATRIX && (
              <p className="mt-1 break-all text-[10px] text-neutral-600">
                {MATRIX_RATES.map((rate) => {
                  const values = matrixSamplesRef.current
                    .filter((sample) => sample.rate === rate)
                    .map((sample) => sample.drift);
                  return `${rate}x n=${values.length} med=${Math.round(median(values))} p95=${Math.round(percentile(values, 95))}`;
                }).join(' · ')}
                {matrixDone ? ' · done' : ''}
              </p>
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
        </>
      )}
    </main>
  );
}
