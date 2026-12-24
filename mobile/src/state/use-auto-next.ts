/**
 * **Tự chuyển video** over the mounted player (mobile spec §6.3, owner
 * 2026-12-24): at the video's own end in Xem it finds the next one, counts
 * down to a deadline and opens it, then hands the route the new video. The
 * same player takes it (see `use-player`). Off, only the queue plays, the same
 * way (owner 2026-12-24); with nothing queued it asks for nothing.
 *
 * A change at the head of the queue while a next video is being chosen,
 * counted down to or opened chooses again.
 *
 * Cancelled by the card's Huỷ, by the player leaving the ended state (play,
 * seek, pause), by the app going to the background without Phát nền, and by
 * whoever owns the screen (`cancel`: mode, sheets; `callOff`: the
 * notification's Dừng). `holding` is true from the end until the next video
 * plays: the native background session is kept up over that gap.
 *
 * Out of sight with Phát nền there is no count. A video that then never
 * starts is stopped, and the line under the video says the phone blocked it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import type { RiffStorage } from '@riff/lib/storage';

import {
  onAppBackground,
  onAppStateChange,
  platformName,
} from '@/platform/app-lifecycle';
import type { PlayerAdapter } from '@/platform/player';
import {
  findNext,
  isVideoEnd,
  openNext,
  type AutoNextSession,
  type NextVideo,
  type StopReason,
} from '@/state/next-video';
import { trustedDurationMs } from '@/state/stored-duration';
import type { VideoSource } from '@/state/video-source';
import { isForeignDuration } from '@/state/watch';

export type UpNext =
  | { phase: 'finding' }
  | { phase: 'counting'; title: string; seconds: number }
  | { phase: 'opening'; title: string };

export const COUNTDOWN_MS = 5_000;
const TICK_MS = 250;
/** How often a playing video is looked at until it is seen to be the video. */
const LOOK_MS = 1_000;
/** How long the session is held for a next video that never plays. */
const HOLD_LIMIT_MS = 20_000;
const MAX_FAILURES = 3;
/** This far before the end, the learner has gone back. */
const MOVED_BACK_MS = 5_000;
/** Player errors that say the video cannot be played here (§8.2). */
const UNPLAYABLE_CODES: readonly number[] = [100, 101, 150];
const UNSTARTED = -1;
const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;

const STOP_COPY: Record<StopReason | 'queue-unplayable' | 'blocked', string> = {
  blocked:
    'Điện thoại đã chặn phát video tiếp khi khoá màn hình. Bấm phát để xem tiếp.',
  'playlist-end': 'Đã hết playlist.',
  'channel-end': 'Kênh không còn video nào chưa phát.',
  'no-channel': 'Chưa biết kênh của video này nên không tự chuyển.',
  failed: 'Chưa tải được video tiếp theo.',
  gone: 'Không mở được danh sách video tiếp theo.',
  unplayable: `${MAX_FAILURES} video liền không phát được nên đã dừng.`,
  'queue-unplayable': 'Video trong hàng chờ không phát được.',
};

type From = { videoId: string; source: VideoSource | undefined };

type Run = {
  abort: AbortController;
  /** Started by the video's end, so leaving the ended state cancels it. */
  fromEnd: boolean;
  from: From;
  /** A countdown is still owed before the next video opens. */
  countdown: boolean;
  /**
   * The queued video that was first when this one was chosen, null for none;
   * unset while the run itself changes the queue.
   */
  head?: string | null;
  ticker?: ReturnType<typeof setInterval>;
  /** Ends the countdown now. */
  go?: () => void;
};

export function useAutoNext(input: {
  session: AutoNextSession;
  storage: RiffStorage;
  /** The ready player; null while it loads. */
  adapter: PlayerAdapter | null;
  /** The video in `adapter`. */
  videoId: string;
  source: VideoSource | undefined;
  /** The stored length, which tells an ad from the video. */
  durationMs: number;
  /** The screen is in Xem and can be moved on. */
  enabled: boolean;
  /** **Tự chuyển video** is on: after the queue, the list goes on. */
  listed: boolean;
  backgroundAudio: boolean;
  /** The next video is not to start now: a sheet is open. */
  blocked: () => boolean;
  /** Asked at a video's end: **Hẹn giờ tắt** takes it and nothing follows. */
  stopsHere: () => boolean;
  /** Pauses, and keeps a video still loading from starting. */
  halt: () => void;
  /** The player's error on this video, if any. */
  errorCode: number | null;
  onAdvance: (videoId: string, source?: VideoSource) => void;
}) {
  const latest = useRef(input);
  latest.current = input;
  const [card, setCard] = useState<UpNext | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  /** The next video is on its way into the player. */
  const [arriving, setArriving] = useState(false);
  const runRef = useRef<Run | null>(null);
  const holdRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The video this hook switched to and has not seen playing. */
  const chosenRef = useRef<string | null>(null);
  /** A change under way was called off since the video last played. */
  const calledOffRef = useRef(false);
  /** This video was stopped for good (timer, Dừng): nothing follows it. */
  const stoppedRef = useRef(false);
  /**
   * A video put in the player has yet to be heard or seen at rest. Calling
   * the change off does not stop that video from starting.
   */
  const comingRef = useRef(false);
  /** Past this, a take no longer waits for the video that has not come. */
  const comingUntilRef = useRef(0);
  /** The app was out of sight while the next video was on its way. */
  const unseenRef = useRef(false);
  const appActiveRef = useRef(true);
  /**
   * Nobody can see the screen. Android keeps the page visible under the
   * background service; iOS also reports inactive under Control Centre.
   */
  const away = () =>
    document.hidden ||
    (!appActiveRef.current && platformName() !== 'ios');

  const endRun = useCallback(() => {
    const run = runRef.current;
    if (run === null) return;
    runRef.current = null;
    run.abort.abort();
    clearInterval(run.ticker);
    setCard(null);
  }, []);
  const release = useCallback(() => {
    clearTimeout(holdRef.current);
    setArriving(false);
  }, []);
  const abandon = useCallback(() => {
    // Nor is another video opened when the player refuses the chosen one.
    chosenRef.current = null;
    endRun();
    release();
  }, [endRun, release]);
  const cancel = useCallback(() => {
    if (runRef.current !== null) calledOffRef.current = true;
    abandon();
  }, [abandon]);
  /** `cancel` for good, as far as this video goes. */
  const callOff = useCallback(() => {
    calledOffRef.current = true;
    stoppedRef.current = true;
    abandon();
  }, [abandon]);
  const stop = useCallback(
    (reason: keyof typeof STOP_COPY) => {
      abandon();
      setMessage(STOP_COPY[reason]);
    },
    [abandon],
  );

  const queueHead = () =>
    latest.current.session.queue.items()[0]?.videoId ?? null;
  /** Off, only what the learner lined up plays: nothing is left of it. */
  const nothingToPlay = () => !latest.current.listed && queueHead() === null;

  /** The next video is in the player: wait for its first sound. */
  const awaitStart = (waitedBefore = false) => {
    comingRef.current = true;
    comingUntilRef.current = Date.now() + HOLD_LIMIT_MS;
    if (!waitedBefore) {
      unseenRef.current = away();
      setArriving(true);
    }
    clearTimeout(holdRef.current);
    holdRef.current = setTimeout(() => {
      if (!unseenRef.current) {
        setArriving(false);
        return;
      }
      const state = latest.current.adapter?.getState() ?? null;
      if (state === PLAYING) {
        setArriving(false);
        return;
      }
      // Slow rather than refused: once more, then give it up.
      if (state === BUFFERING && !waitedBefore) {
        awaitStart(true);
        return;
      }
      latest.current.halt();
      stop(state === null || state === BUFFERING ? 'failed' : 'blocked');
    }, HOLD_LIMIT_MS);
  };

  /** True when that makes too many in a row. */
  const countUnplayable = (videoId: string) => {
    const { session } = latest.current;
    session.queue.remove(videoId);
    session.done.add(videoId);
    session.failures += 1;
    if (session.failures < MAX_FAILURES) return false;
    session.failures = 0;
    return true;
  };

  /** Wait out the card. Never settles once the run is cancelled. */
  const countDown = (run: Run, title: string) =>
    new Promise<void>((resolve) => {
      // A deadline: a throttled timer still ends on time, or at once after.
      const deadline = Date.now() + COUNTDOWN_MS;
      run.go = () => {
        run.go = undefined;
        clearInterval(run.ticker);
        resolve();
      };
      const tick = () => {
        const player = latest.current.adapter;
        if (
          player !== null &&
          player.getTimeMs() < player.getDurationMs() - MOVED_BACK_MS
        ) {
          cancel();
          return;
        }
        const left = deadline - Date.now();
        if (left <= 0) {
          run.go?.();
          return;
        }
        setCard({ phase: 'counting', title, seconds: Math.ceil(left / 1000) });
      };
      run.ticker = setInterval(tick, TICK_MS);
      tick();
    });

  /** From `from` to the next video that can be played. */
  const change = async (
    from: From,
    countdown: boolean,
    fromEnd = countdown,
  ) => {
    endRun();
    calledOffRef.current = false;
    if (nothingToPlay()) return;
    const run: Run = {
      abort: new AbortController(),
      fromEnd,
      from,
      countdown,
    };
    runRef.current = run;
    const { signal } = run.abort;
    const { session, storage } = latest.current;
    setMessage(null);
    setCard({ phase: 'finding' });
    let after = from;
    let next: NextVideo;
    for (let first = true; ; first = false) {
      run.head = queueHead();
      const step = await findNext(session, after, signal);
      if (signal.aborted) return;
      if ('stop' in step) {
        stop(step.stop);
        return;
      }
      next = step.next;
      if (first && countdown) {
        // Nobody can see a count with the screen locked.
        if (!(latest.current.backgroundAudio && away())) {
          await countDown(run, next.video.title);
          if (signal.aborted) return;
        }
        run.countdown = false;
      }
      setCard({ phase: 'opening', title: next.video.title });
      let opened: Awaited<ReturnType<typeof openNext>>;
      try {
        opened = await openNext(storage, next, signal);
      } catch {
        if (!signal.aborted) stop('failed');
        return;
      }
      if (signal.aborted) return;
      if (opened === 'opened') break;
      // Taking it out of the queue is no change of the learner's plan.
      run.head = undefined;
      if (countUnplayable(next.video.videoId)) {
        stop('unplayable');
        return;
      }
      if (nothingToPlay()) {
        stop('queue-unplayable');
        return;
      }
      after = { videoId: next.video.videoId, source: next.source };
    }
    runRef.current = null;
    setCard(null);
    chosenRef.current = next.video.videoId;
    awaitStart();
    latest.current.onAdvance(next.video.videoId, next.source);
  };

  const { adapter, videoId, enabled, errorCode, session } = input;
  const changeRef = useRef(change);
  changeRef.current = change;
  const followRef = useRef<((state: number) => void) | null>(null);

  useEffect(
    () =>
      session.queue.subscribe(() => {
        const run = runRef.current;
        if (run?.head === undefined || run.head === queueHead()) return;
        void changeRef.current(run.from, run.countdown, run.fromEnd);
      }),
    // `queueHead` reads through `latest`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session],
  );

  useEffect(() => {
    if (adapter === null) return;
    /** The video itself (not an ad) has played in this player. */
    let played = false;
    let looking: ReturnType<typeof setInterval> | undefined;
    const storedMs = () => {
      const { durationMs } = latest.current;
      return trustedDurationMs(adapter, durationMs) || durationMs;
    };
    const stopLooking = () => {
      clearInterval(looking);
      looking = undefined;
    };
    const look = () => {
      if (adapter.getState() !== PLAYING) return;
      const reported = adapter.getDurationMs();
      if (reported <= 0 || isForeignDuration(storedMs(), reported)) return;
      played = true;
      const { session, videoId: watched } = latest.current;
      session.done.add(watched);
      session.failures = 0;
      chosenRef.current = null;
      stopLooking();
    };
    const follow = (state: number) => {
      if (state !== BUFFERING && state !== UNSTARTED) comingRef.current = false;
      if (state === PLAYING) {
        calledOffRef.current = false;
        stoppedRef.current = false;
        release();
        // A start out of sight may be one that is about to be paused.
        if (!away()) setMessage(null);
        look();
        if (!played) looking ??= setInterval(look, LOOK_MS);
      } else {
        stopLooking();
      }
      // The app pauses a video the player refused; only play ends that skip.
      const left =
        state === PLAYING ||
        (runRef.current?.fromEnd === true &&
          (state === PAUSED || state === BUFFERING));
      if (left) endRun();
      if (state !== ENDED) return;
      // The event's state: the player's cached one can lag behind it.
      const ended = isVideoEnd({
        state,
        played,
        storedMs: storedMs(),
        reportedMs: adapter.getDurationMs(),
        timeMs: adapter.getTimeMs(),
      });
      const now = latest.current;
      // A player stopped by the timer can answer with "ended".
      if (!ended || stoppedRef.current || now.stopsHere()) return;
      if (!now.enabled || runRef.current !== null || mayNotChange()) return;
      void change({ videoId: now.videoId, source: now.source }, true);
    };
    look();
    followRef.current = follow;
    const unsubscribe = adapter.onStateChange(follow);
    return () => {
      followRef.current = null;
      stopLooking();
      unsubscribe();
      // A countdown belongs to the player it started on.
      endRun();
    };
    // Everything else is read through `latest`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter]);

  /** A sheet is open, or the app is away without Phát nền. */
  const mayNotChange = () =>
    latest.current.blocked() ||
    (document.hidden && !latest.current.backgroundAudio);

  // A video the app chose that the player refuses is passed over.
  useEffect(() => {
    // A video the player refused is not on its way.
    if (errorCode !== null) comingRef.current = false;
    const now = latest.current;
    if (
      errorCode === null ||
      !UNPLAYABLE_CODES.includes(errorCode) ||
      !now.enabled ||
      chosenRef.current !== now.videoId
    ) {
      return;
    }
    chosenRef.current = null;
    // Not under the learner's hands: the video stays, with its own notice.
    if (mayNotChange()) return;
    if (countUnplayable(now.videoId)) {
      stop('unplayable');
      return;
    }
    if (nothingToPlay()) {
      stop('queue-unplayable');
      return;
    }
    void change({ videoId: now.videoId, source: now.source }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorCode, videoId]);

  useEffect(() => {
    calledOffRef.current = false;
    stoppedRef.current = false;
    setMessage(null);
  }, [videoId]);
  useEffect(() => {
    if (enabled) return;
    // Left Xem with a video still loading: it is not to start elsewhere.
    if (comingRef.current) latest.current.halt();
    cancel();
    setMessage(null);
  }, [cancel, enabled]);
  useEffect(
    () =>
      onAppBackground(() => {
        if (latest.current.backgroundAudio) return;
        // Halted here: cancelling forgets that one was on its way.
        if (comingRef.current) latest.current.halt();
        cancel();
      }),
    [cancel],
  );
  useEffect(() => cancel, [cancel]);
  // Locked while it counts: with Phát nền the change is made at once.
  useEffect(() => {
    const left = () => {
      if (!away()) return;
      unseenRef.current = true;
      if (latest.current.backgroundAudio) runRef.current?.go?.();
    };
    document.addEventListener('visibilitychange', left);
    const unlisten = onAppStateChange((isActive) => {
      appActiveRef.current = isActive;
      left();
    });
    return () => {
      document.removeEventListener('visibilitychange', left);
      unlisten();
    };
    // `away` reads live values only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playNow = useCallback(() => runRef.current?.go?.(), []);
  const calledOff = useCallback(() => calledOffRef.current, []);
  /** A video that has ended moves on now, if there is something to play. */
  const recheckEnd = useCallback(() => {
    if (!stoppedRef.current && latest.current.adapter?.getState() === ENDED) {
      followRef.current?.(ENDED);
    }
  }, []);

  return {
    card,
    message,
    /** The next video is chosen and has not played yet. */
    arriving,
    /** Another caller put the next video in the player (a step). */
    awaitStart: () => awaitStart(),
    /** A video put in the player may still start by itself. */
    coming: () => comingRef.current && Date.now() < comingUntilRef.current,
    holding: card !== null || arriving,
    playNow,
    recheckEnd,
    calledOff,
    cancel,
    callOff,
  };
}
