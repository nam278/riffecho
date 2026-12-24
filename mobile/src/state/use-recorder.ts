/**
 * One-take recorder hook (mobile spec §6.5/§8.5): permission → pause video →
 * record with live waveform → stop → hear your own take. The take blob and
 * its object URL live in memory only and are revoked on retry/unmount.
 * Error copy and mic classification come from the shared `lib/recorder`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  AUTO_STOP_MIN_MS,
  autoStopMs,
  classifyMicError,
  PAUSE_SETTLE_MS,
  recorderErrorMessage,
  type MicErrorKind,
  type MicPermissionState,
  type RecorderError,
  type Take,
} from '@riff/lib/recorder';

import {
  checkMicPermission,
  requestMicPermission,
} from '@/platform/mic-permission';
import {
  pushLevel,
  startRecording,
  type RecordingHandle,
} from '@/platform/recorder';
import {
  createRecorderMeter,
  type RecorderMeterStore,
} from '@/state/recorder-meter';

export type RecorderUiStage = 'idle' | 'requesting' | 'recording' | 'recorded' | 'error';

/**
 * UI error channel: mic failures plus the pause-verification failure
 * (video would not pause before capture, extension `pause-timeout`).
 */
export type RecorderUiErrorKind = MicErrorKind | 'pause-timeout';

export type UseRecorderOptions = {
  /**
   * Duration of the sentence (or manual range) being practised. The
   * take auto-stops at the shared cap `autoStopMs(riffDurationMs)`
   * (min 6s, max 15s, segment + 2s — design-spec §8.3), exactly like
   * the extension recorder; missing/invalid collapses to the 6s floor.
   */
  riffDurationMs?: number;
  /** Awaited (plus the shared settle) right before capture starts. */
  pauseBeforeRecord?: () => Promise<void> | void;
  /**
   * Watches for the video playing under a take, from the pause above to the
   * end of capture; `heard` throws the take away (Hard rule 6). Returns how
   * to stop watching.
   */
  watchPlayback?: (heard: () => void) => () => void;
  /** Fired with the take stream when capture starts (live transcript). */
  onRecordingStart?: (stream: MediaStream) => void;
  /** Fired after capture stops and the take is saved. */
  onRecordingStop?: () => void;
};

export type RecorderController = {
  stage: RecorderUiStage;
  permission: MicPermissionState;
  errorKind: RecorderUiErrorKind | null;
  errorMessage: string | null;
  /** Level bars and elapsed time; subscribe to it, it is not React state. */
  meter: RecorderMeterStore;
  /** Auto-stop cap of the current/last take (what the timer counts to). */
  autoStopMs: number;
  take: Take | null;
  isPlayingTake: boolean;
  /** Why the last take playback failed (extension copy); null when fine. */
  takePlaybackError: string | null;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Discard the take and return to idle (Thử lại). */
  reset: () => void;
  /** Play the saved take; press again to stop. */
  toggleTakePlayback: () => void;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

/** Extension copy when the saved take cannot be played back. */
const TAKE_PLAYBACK_ERROR = 'Không phát được bản ghi — thử lại.';

export function toRecorderError(kind: RecorderUiErrorKind): RecorderError {
  switch (kind) {
    case 'not-found':
      return 'mic-not-found';
    case 'failed':
      return 'mic-failed';
    case 'pause-timeout':
      return 'pause-timeout';
    default:
      return 'mic-denied';
  }
}

export function useRecorder(options: UseRecorderOptions = {}): RecorderController {
  const [stage, setStage] = useState<RecorderUiStage>('idle');
  const [permission, setPermission] = useState<MicPermissionState>('unknown');
  const [errorKind, setErrorKind] = useState<RecorderUiErrorKind | null>(null);
  const [meter] = useState(createRecorderMeter);
  const [autoStopStateMs, setAutoStopStateMs] = useState(AUTO_STOP_MIN_MS);
  const [take, setTake] = useState<Take | null>(null);
  const [isPlayingTake, setIsPlayingTake] = useState(false);
  const [takePlaybackError, setTakePlaybackError] = useState<string | null>(null);

  const handleRef = useRef<RecordingHandle | null>(null);
  // Bumped on every start/reset/unmount: an async start that finishes after
  // a cancel must discard its handle instead of orphan-recording.
  const generationRef = useRef(0);
  const takeRef = useRef<Take | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const unsubscribeLevelRef = useRef<(() => void) | null>(null);
  const unwatchRef = useRef<(() => void) | null>(null);
  const takeIdRef = useRef(0);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  // Latest `stop` for the auto-stop timeout scheduled in `start`
  // (assigned after `stop` below; the timeout only fires while
  // recording, by which time a render has refreshed it).
  const stopRef = useRef<() => Promise<void>>(async () => undefined);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const endWatch = useCallback(() => {
    unwatchRef.current?.();
    unwatchRef.current = null;
  }, []);

  /** Tear down the live capture (timer, level feed, recorder, tracks). */
  const stopLiveCapture = useCallback(
    (handle?: RecordingHandle | null) => {
      clearTimer();
      endWatch();
      unsubscribeLevelRef.current?.();
      unsubscribeLevelRef.current = null;
      const target = handle ?? handleRef.current;
      if (handleRef.current === target) {
        handleRef.current = null;
      }
      target?.cancel();
    },
    [clearTimer, endWatch],
  );

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio !== null) {
      audio.pause();
      audioRef.current = null;
    }
    setIsPlayingTake(false);
    setTakePlaybackError(null);
  }, []);

  const discardTake = useCallback(() => {
    stopPlayback();
    const current = takeRef.current;
    if (current !== null) {
      URL.revokeObjectURL(current.url);
      takeRef.current = null;
      setTake(null);
    }
  }, [stopPlayback]);

  const refreshPermission = useCallback(async () => {
    const next = await checkMicPermission();
    setPermission(next);
  }, []);

  useEffect(() => {
    void refreshPermission();
    return () => {
      generationRef.current += 1;
      stopLiveCapture();
      const audio = audioRef.current;
      audio?.pause();
      audioRef.current = null;
      const current = takeRef.current;
      if (current !== null) {
        URL.revokeObjectURL(current.url);
        takeRef.current = null;
      }
    };
  }, [refreshPermission, stopLiveCapture]);

  const start = useCallback(async () => {
    if (stage === 'requesting' || stage === 'recording') {
      return;
    }
    const generation = (generationRef.current += 1);
    const isCurrent = () => generationRef.current === generation;
    discardTake();
    setErrorKind(null);
    meter.set({ bars: [], elapsedMs: 0 });
    setStage('requesting');
    try {
      let next = permission;
      if (next !== 'granted') {
        next = await requestMicPermission();
        if (!isCurrent()) return;
        setPermission(next);
      }
      // The iOS status also covers speech recognition, so `denied` may
      // still have a usable microphone: let getUserMedia decide.
      if (next !== 'granted' && next !== 'denied') {
        setErrorKind('failed');
        setStage('error');
        return;
      }
      await optionsRef.current.pauseBeforeRecord?.();
      if (!isCurrent()) return;
      unwatchRef.current =
        optionsRef.current.watchPlayback?.(() => {
          generationRef.current += 1;
          stopLiveCapture();
          setErrorKind('pause-timeout');
          setStage('error');
        }) ?? null;
      await sleep(PAUSE_SETTLE_MS);
      if (!isCurrent()) return;
      // The app may have left the screen behind a permission prompt.
      if (document.hidden) {
        endWatch();
        setStage('idle');
        return;
      }
      const handle = await startRecording();
      if (!isCurrent()) {
        // Cancelled while arming (reset/unmount): never orphan-record.
        handle.cancel();
        return;
      }
      setPermission('granted');
      // It may also have left while the recorder was starting.
      if (document.hidden) {
        handle.cancel();
        endWatch();
        setStage('idle');
        return;
      }
      handleRef.current = handle;
      unsubscribeLevelRef.current = handle.onLevel((level) => {
        meter.set({ bars: pushLevel(meter.get().bars, level) });
      });
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        meter.set({ elapsedMs: Date.now() - startedAt });
      }, 100);
      setStage('recording');
      // Auto-stop parity with the extension recorder (owner
      // 2026-12-14): the take ends itself at the shared cap so a
      // forgotten recording cannot run away behind the card. The
      // latest `stop` is invoked via stopRef because `stop` closes
      // over the stage state at schedule time.
      const limit = autoStopMs(optionsRef.current.riffDurationMs ?? 0);
      setAutoStopStateMs(limit);
      autoStopTimerRef.current = window.setTimeout(() => {
        autoStopTimerRef.current = null;
        void stopRef.current();
      }, limit);
      optionsRef.current.onRecordingStart?.(handle.stream);
    } catch (error) {
      if (!isCurrent()) return;
      stopLiveCapture();
      // pauseBeforeRecord rejects with this sentinel when the video
      // refuses to pause in time (extension `pause-timeout`).
      if (error instanceof Error && error.message === 'pause-timeout') {
        setErrorKind('pause-timeout');
      } else {
        setErrorKind(classifyMicError(error as { name?: string }));
      }
      setStage('error');
    }
  }, [discardTake, endWatch, meter, permission, stage, stopLiveCapture]);

  const stop = useCallback(async () => {
    const handle = handleRef.current;
    if (handle === null || stage !== 'recording') {
      return;
    }
    const generation = generationRef.current;
    const isCurrent = () => generationRef.current === generation;
    handleRef.current = null;
    clearTimer();
    unsubscribeLevelRef.current?.();
    unsubscribeLevelRef.current = null;
    let result;
    try {
      result = await handle.stop();
    } catch {
      if (!isCurrent()) return;
      endWatch();
      optionsRef.current.onRecordingStop?.();
      setErrorKind('failed');
      setStage('error');
      return;
    }
    if (!isCurrent()) return;
    endWatch();
    optionsRef.current.onRecordingStop?.();
    if (result.blob.size === 0) {
      setErrorKind('failed');
      setStage('error');
      return;
    }
    takeIdRef.current += 1;
    const nextTake: Take = {
      id: takeIdRef.current,
      blob: result.blob,
      url: URL.createObjectURL(result.blob),
      durationMs: result.durationMs,
    };
    takeRef.current = nextTake;
    setTake(nextTake);
    setStage('recorded');
  }, [clearTimer, endWatch, stage]);

  useEffect(() => {
    stopRef.current = stop;
  });

  const reset = useCallback(() => {
    generationRef.current += 1;
    stopLiveCapture();
    discardTake();
    meter.set({ bars: [], elapsedMs: 0 });
    setErrorKind(null);
    setStage('idle');
  }, [discardTake, meter, stopLiveCapture]);

  const toggleTakePlayback = useCallback(() => {
    const current = takeRef.current;
    if (current === null) {
      return;
    }
    if (isPlayingTake) {
      stopPlayback();
      return;
    }
    setTakePlaybackError(null);
    const audio = new Audio(current.url);
    audioRef.current = audio;
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setIsPlayingTake(false);
    };
    audio.onerror = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
        // Extension parity: a take that cannot play says so instead of
        // silently doing nothing (useDrillPlayback copy).
        setTakePlaybackError(TAKE_PLAYBACK_ERROR);
      }
      setIsPlayingTake(false);
    };
    void audio.play().then(
      () => setIsPlayingTake(true),
      () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          setTakePlaybackError(TAKE_PLAYBACK_ERROR);
        }
        setIsPlayingTake(false);
      },
    );
  }, [isPlayingTake, stopPlayback]);

  return {
    stage,
    permission,
    errorKind,
    errorMessage:
      errorKind === null
        ? null
        : recorderErrorMessage(toRecorderError(errorKind)),
    meter,
    autoStopMs: autoStopStateMs,
    take,
    isPlayingTake,
    takePlaybackError,
    start,
    stop,
    reset,
    toggleTakePlayback,
  };
}
