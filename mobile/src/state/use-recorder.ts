/**
 * One-take recorder hook (mobile spec §6.5/§8.5): permission → pause video →
 * record with live waveform → stop → hear your own take. The take blob and
 * its object URL live in memory only and are revoked on retry/unmount.
 * Error copy and mic classification come from the shared `lib/recorder`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import {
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

export type RecorderUiStage = 'idle' | 'requesting' | 'recording' | 'recorded' | 'error';

export type UseRecorderOptions = {
  /** Awaited (plus the shared settle) right before capture starts. */
  pauseBeforeRecord?: () => Promise<void> | void;
  /** Fired with the take stream when capture starts (live transcript). */
  onRecordingStart?: (stream: MediaStream) => void;
  /** Fired after capture stops and the take is saved. */
  onRecordingStop?: () => void;
};

export type RecorderController = {
  stage: RecorderUiStage;
  permission: MicPermissionState;
  errorKind: MicErrorKind | null;
  errorMessage: string | null;
  bars: number[];
  elapsedMs: number;
  take: Take | null;
  isPlayingTake: boolean;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** Discard the take and return to idle (Thử lại). */
  reset: () => void;
  /** Play the saved take; press again to stop. */
  toggleTakePlayback: () => void;
  refreshPermission: () => Promise<void>;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function toRecorderError(kind: MicErrorKind): RecorderError {
  switch (kind) {
    case 'not-found':
      return 'mic-not-found';
    case 'failed':
      return 'mic-failed';
    default:
      return 'mic-denied';
  }
}

export function useRecorder(options: UseRecorderOptions = {}): RecorderController {
  const [stage, setStage] = useState<RecorderUiStage>('idle');
  const [permission, setPermission] = useState<MicPermissionState>('unknown');
  const [errorKind, setErrorKind] = useState<MicErrorKind | null>(null);
  const [bars, setBars] = useState<number[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [isPlayingTake, setIsPlayingTake] = useState(false);

  const handleRef = useRef<RecordingHandle | null>(null);
  const takeRef = useRef<Take | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const unsubscribeLevelRef = useRef<(() => void) | null>(null);
  const takeIdRef = useRef(0);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (audio !== null) {
      audio.pause();
      audioRef.current = null;
    }
    setIsPlayingTake(false);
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
      clearTimer();
      unsubscribeLevelRef.current?.();
      unsubscribeLevelRef.current = null;
      handleRef.current?.cancel();
      handleRef.current = null;
      const audio = audioRef.current;
      audio?.pause();
      audioRef.current = null;
      const current = takeRef.current;
      if (current !== null) {
        URL.revokeObjectURL(current.url);
        takeRef.current = null;
      }
    };
  }, [clearTimer, refreshPermission]);

  const start = useCallback(async () => {
    if (stage === 'requesting' || stage === 'recording') {
      return;
    }
    discardTake();
    setErrorKind(null);
    setBars([]);
    setElapsedMs(0);
    setStage('requesting');
    try {
      let next = permission;
      if (next !== 'granted') {
        next = await requestMicPermission();
        setPermission(next);
      }
      if (next !== 'granted') {
        setErrorKind(next === 'denied' ? 'denied' : 'failed');
        setStage('error');
        return;
      }
      await optionsRef.current.pauseBeforeRecord?.();
      await sleep(PAUSE_SETTLE_MS);
      const handle = await startRecording();
      handleRef.current = handle;
      const levelUnsubscribe = handle.onLevel((level) => {
        setBars((prev) => pushLevel(prev, level));
      });
      unsubscribeLevelRef.current = levelUnsubscribe;
      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        setElapsedMs(Date.now() - startedAt);
      }, 100);
      setStage('recording');
      optionsRef.current.onRecordingStart?.(handle.stream);
    } catch (error) {
      clearTimer();
      unsubscribeLevelRef.current?.();
      unsubscribeLevelRef.current = null;
      handleRef.current = null;
      setErrorKind(classifyMicError(error as { name?: string }));
      setStage('error');
    }
  }, [clearTimer, discardTake, permission, stage]);

  const stop = useCallback(async () => {
    const handle = handleRef.current;
    if (handle === null || stage !== 'recording') {
      return;
    }
    handleRef.current = null;
    clearTimer();
    unsubscribeLevelRef.current?.();
    unsubscribeLevelRef.current = null;
    const result = await handle.stop();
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
  }, [clearTimer, stage]);

  const reset = useCallback(() => {
    if (handleRef.current !== null) {
      handleRef.current.cancel();
      handleRef.current = null;
    }
    clearTimer();
    unsubscribeLevelRef.current?.();
    unsubscribeLevelRef.current = null;
    discardTake();
    setBars([]);
    setElapsedMs(0);
    setErrorKind(null);
    setStage('idle');
  }, [clearTimer, discardTake]);

  const toggleTakePlayback = useCallback(() => {
    const current = takeRef.current;
    if (current === null) {
      return;
    }
    if (isPlayingTake) {
      stopPlayback();
      return;
    }
    const audio = new Audio(current.url);
    audioRef.current = audio;
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setIsPlayingTake(false);
    };
    void audio.play().then(
      () => setIsPlayingTake(true),
      () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
        }
        setIsPlayingTake(false);
      },
    );
  }, [isPlayingTake, stopPlayback]);

  return {
    stage,
    permission,
    errorKind,
    errorMessage: errorKind === null ? null : recorderErrorMessage(toRecorderError(errorKind)),
    bars,
    elapsedMs,
    take,
    isPlayingTake,
    start,
    stop,
    reset,
    toggleTakePlayback,
    refreshPermission,
  };
}
