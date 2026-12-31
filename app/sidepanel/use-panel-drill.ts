/**
 * Drill, recorder and take-playback orchestration (v1.33 one-sentence card).
 * Owns the drill state-machine wiring and the transport actions: hear the
 * sample, record, hear the take, retry over it, advance or skip.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import {
  bossPageOpensNow,
  rewardSentenceKey,
} from '@/components/game/use-beat';
import {
  buildDrillCheckResult,
  drillCheckGate,
} from '@/features/drill/drill-check';
import {
  drillEntryStopAction,
  hideStopAction,
  sampleStartAction,
  transitionPlayback,
} from '@/features/drill/drill-playback-policy';
import { resolveLiveTranscriptEngine } from '@/lib/live-transcribe';
import { useDrill } from '@/features/drill/hooks/useDrill';
import { useDrillPlayback } from '@/features/drill/hooks/useDrillPlayback';
import { useLiveTranscript } from '@/features/drill/hooks/useLiveTranscript';
import { useRecorder } from '@/features/drill/hooks/useRecorder';
import { dictationWordCount, type DictationResult } from '@/lib/dictation';
import { resolveDeviceSpeechSupport } from '@/lib/device-speech';
import type { Take } from '@/lib/recorder';

import { getOwnWindowId } from './messaging';
import {
  canStartRecording,
  isAwayStatus,
  previousSegmentId,
} from './rules';
import { useRiffStore } from './store';
import type { PanelState } from './use-panel-state';

export function usePanelDrill(
  state: PanelState,
  options: { inPageFrame: boolean },
) {
  const {
    activeSegment,
    away,
    controlsDisabled,
    dictationGame,
    dictation,
    dictationIgnoreEdgeExtrasPreference,
    markChecked,
    mode,
    modeCapabilities,
    nextRiffId,
    presentVideoId,
    range,
    riffDurationMs,
    sentenceReward,
    session,
    view,
  } = state;

  // Luyện's Kiểm tra state lives in the panel hook, not the #129 drill reducer:
  // the machine still owns riff navigation and mic recovery only. The result
  // belongs to the current take and is dropped by every boundary below.
  const [checkResult, setCheckResult] = useState<DictationResult | null>(null);

  // Nghe chép never records: its one-pass LOOP_PHASE completions are irrelevant
  // to the drill machine.
  const drill = useDrill();
  // Live text attaches to the take. The device default needs Chrome's
  // on-device engine; TinyASR is optional on-device (its missing model
  // surfaces as a hint/error at take time); the Gemini opt-in still needs the
  // provider capability (never a provider id). A disabled engine never starts
  // recognition, and the local recording is never touched.
  const liveEngine = resolveLiveTranscriptEngine({
    preferAi: state.aiProvider.preferAi,
    tinyasr: state.aiProvider.tinyasr,
  });
  const liveSupported =
    state.aiProvider.ready &&
    (liveEngine === 'gemini'
      ? state.aiProvider.supportsLiveTranscription
      : liveEngine === 'tinyasr'
        ? true
        : resolveDeviceSpeechSupport().onDevice);
  const liveTranscript = useLiveTranscript({
    enabled: liveSupported,
    engine: liveEngine,
    inPageFrame: options.inPageFrame,
  });
  const recorder = useRecorder({
    riffDurationMs,
    disabled: controlsDisabled || range === null,
    inPageFrame: options.inPageFrame,
    mayCapture: () =>
      document.visibilityState !== 'hidden' &&
      !isAwayStatus(useRiffStore.getState().status),
    onDrillEvent: drill.dispatch,
    onRecordingAborted: drill.rearm,
    onRecordingStart: (stream) => {
      // A new take owns its own transcript and check; the previous diff must
      // never survive into the next recording.
      setCheckResult(null);
      liveTranscript.start(stream);
    },
    onRecordingStop: liveTranscript.stop,
    onTakeSaved: () => {
      // The saved take replaces the previous one (MAX_TAKES = 1); its
      // transcript starts fresh. One saved take = one attempt, so Thử lại
      // counts again, while Câu trước/Câu sau/Bỏ qua never save and never write.
      setCheckResult(null);
      if (range) {
        session.recordAttempt(range.id);
      }
    },
    stopVideo: session.stopRiff,
  });

  const takePlayback = useDrillPlayback({
    stopRiff: session.stopRiff,
  });

  const activeTake = recorder.activeTake;
  const previousRiffId = previousSegmentId(
    view.segments,
    view.activeSegmentId,
  );
  const lastVideoIdRef = useRef(view.videoId);

  // Chrome can hide the side panel without unmounting it. Drill playback (the
  // sample or the take) and Máy nghe must stop then; Xem keeps its continuous
  // video because the panel owns no drill playback there.
  const stopHiddenPlayback = useCallback(() => {
    if (document.visibilityState !== 'hidden') {
      return;
    }
    // A hidden panel stops listening and keeps what was heard for the take.
    liveTranscript.stop();
    if (
      hideStopAction({
        drill: modeCapabilities.drill,
        takeRunning: takePlayback.running,
        loopPhase: view.loopPhase,
      }) === 'stop'
    ) {
      takePlayback.cancel();
      void session.stopRiff();
    }
  }, [
    liveTranscript.stop,
    modeCapabilities.drill,
    session.stopRiff,
    takePlayback.cancel,
    takePlayback.running,
    view.loopPhase,
  ]);

  useEffect(() => {
    document.addEventListener('visibilitychange', stopHiddenPlayback);
    return () => {
      document.removeEventListener('visibilitychange', stopHiddenPlayback);
    };
  }, [stopHiddenPlayback]);

  // First entry into Luyện or Mẫu câu (owner recheck 2026-12-13): opening the
  // panel with Luyện already selected — or an SPA video change while in
  // Luyện — never crosses the controller's mode-switch STOP, so the
  // video would play continuously behind the card. Stop it once per
  // activation/tab/video once the tab is resolved; leaving those modes
  // or `/watch` (videoId null) re-arms the guard, while a transient
  // unresolved tab keeps its key and does not refire. Nghe chép is
  // excluded: its hook owns the STOP-then-one-pass handshake.
  const drillEntryStoppedRef = useRef<string | null>(null);
  const stopRiffRef = useRef(session.stopRiff);
  stopRiffRef.current = session.stopRiff;
  const stopsOnEntry = modeCapabilities.drill || modeCapabilities.phrases;
  const drillVideoId = presentVideoId;
  const drillTabId = view.tabId;
  useEffect(() => {
    if (!stopsOnEntry || drillVideoId === null) {
      drillEntryStoppedRef.current = null;
      return;
    }
    if (
      drillEntryStopAction({
        drill: stopsOnEntry,
        videoId: drillVideoId,
        tabId: drillTabId,
        stoppedForKey: drillEntryStoppedRef.current,
      }) === 'stop' &&
      drillTabId !== null
    ) {
      drillEntryStoppedRef.current = `${drillTabId}:${drillVideoId}`;
      void stopRiffRef.current();
    }
  }, [stopsOnEntry, drillTabId, drillVideoId]);

  // `playRiff`/`selectRiff` only report `playing` after the PLAY_RIFF
  // round-trip. If the panel hides mid-request, the listener above saw `idle`
  // and let the one-pass sample start unseen; watch the phase transition so a
  // hidden panel always stops drill-owned playback.
  useEffect(() => {
    stopHiddenPlayback();
  }, [stopHiddenPlayback]);

  // The learner left the video: a running take is stopped and kept, one still
  // getting ready is cancelled. Nothing records in the background.
  useEffect(() => {
    if (!away) {
      return;
    }
    takePlayback.cancel();
    recorder.stop();
  }, [away, takePlayback.cancel, recorder.stop]);

  // The same when the panel itself is hidden (in-page, on a tab switch). The
  // microphone permission tab hides it on purpose, so that one does not count.
  useEffect(() => {
    const stopTake = () => {
      if (
        document.visibilityState === 'hidden' &&
        !useRiffStore.getState().permissionPageOpen
      ) {
        recorder.stop();
      }
    };
    document.addEventListener('visibilitychange', stopTake);
    return () => document.removeEventListener('visibilitychange', stopTake);
  }, [recorder.stop]);

  // Another tab of this window coming forward says so before any poll does.
  // The permission tab is one the panel opened itself.
  useEffect(() => {
    const tabs = typeof chrome === 'undefined' ? null : chrome.tabs;
    if (!tabs?.onActivated) {
      return;
    }
    const stopTake = (info: { tabId: number; windowId: number }) => {
      void getOwnWindowId().then((windowId) => {
        const { tabId, permissionPageOpen } = useRiffStore.getState();
        if (
          !permissionPageOpen &&
          info.windowId === windowId &&
          info.tabId !== tabId
        ) {
          recorder.stop();
        }
      });
    };
    tabs.onActivated.addListener(stopTake);
    return () => tabs.onActivated.removeListener(stopTake);
  }, [recorder.stop]);

  useEffect(() => {
    if (lastVideoIdRef.current === view.videoId) {
      return;
    }
    lastVideoIdRef.current = view.videoId;
    drill.videoChanged();
    takePlayback.cancel();
    liveTranscript.clear();
    setCheckResult(null);
    recorder.reset();
  }, [
    view.videoId,
    drill.videoChanged,
    takePlayback.cancel,
    liveTranscript.clear,
    recorder.reset,
  ]);

  // Leaving/entering a practice mode is a context change: a diff from Luyện
  // must never survive into Xem/Nghe chép and back within this panel session.
  useEffect(() => {
    setCheckResult(null);
  }, [mode]);

  const samplePlaying =
    view.loopPhase === 'playing' || view.loopPhase === 'gap';
  const canRecord = canStartRecording({
    controlsDisabled,
    hasRange: range !== null,
    recorderActive: recorder.active,
    samplePlaying,
    micBlocked: recorder.micBlocked,
  });

  const clearTakes = useCallback(() => {
    setCheckResult(null);
    liveTranscript.clear();
    recorder.clearTakes();
  }, [liveTranscript.clear, recorder.clearTakes]);

  const chooseRiff = useCallback(
    (segmentId: string, transition: 'select' | 'next') => {
      if (transitionPlayback(transition) === 'play') {
        void session.selectRiff(segmentId);
      } else {
        void session.focusRiff(segmentId);
      }
    },
    [session.focusRiff, session.selectRiff],
  );

  /**
   * Shared Câu trước / Câu sau / Bỏ qua navigation. It mirrors Nghe chép's
   * row: moving away drops the current take/diff (never commits a game check)
   * and only selects the target riff, without auto-playing the sample.
   */
  const navigateToRiff = useCallback(
    (segmentId: string) => {
      if (recorder.active) {
        toast.info('Đang thu — dừng bản ghi trước khi đổi câu.');
        return;
      }
      takePlayback.cancel();
      clearTakes();
      drill.startRiff(segmentId);
      chooseRiff(segmentId, 'next');
    },
    [
      chooseRiff,
      clearTakes,
      drill.startRiff,
      recorder.active,
      takePlayback.cancel,
    ],
  );

  const handleSelectRiff = useCallback(
    (segmentId: string) => {
      if (recorder.active) {
        toast.info('Đang thu — dừng bản ghi trước khi đổi câu.');
        return;
      }
      takePlayback.cancel();
      clearTakes();
      if (drill.state.phase === 'recording') {
        // SELECT_RIFF deliberately refuses while the recorder is armed; moving
        // to another riff means leaving that armed attempt.
        drill.cancel();
      }
      drill.startRiff(segmentId);
      chooseRiff(segmentId, 'select');
    },
    [
      chooseRiff,
      clearTakes,
      drill.cancel,
      drill.startRiff,
      drill.state.phase,
      recorder.active,
      takePlayback.cancel,
    ],
  );

  const handlePlay = () => {
    if (recorder.active || takePlayback.running || range === null) {
      return;
    }
    if (sampleStartAction(drill.state.phase) === 'select') {
      // No riff selected yet: adopt the active range without dropping a take.
      takePlayback.cancel();
      drill.startRiff(range.id);
    }
    void session.playRiff();
  };

  const handleRecord = () => {
    if (recorder.canStop) {
      recorder.stop();
      return;
    }
    if (!canRecord || range === null) {
      return;
    }
    if (drill.state.phase === 'error' && !recorder.micBlocked) {
      // A hardware/temporary failure is retryable without a grant.
      drill.micGranted();
    }
    if (drill.state.phase === 'idle' || drill.state.phase === 'next') {
      drill.startRiff(range.id);
    }
    // The sample must not play into the take; `recording` additionally stops
    // the video before the microphone opens.
    takePlayback.cancel();
    void recorder.start();
  };

  const handlePlayTake = useCallback(
    (take: Take) => {
      if (recorder.active) {
        return;
      }
      void takePlayback.playTake(take);
    },
    [recorder.active, takePlayback.playTake],
  );

  // Kiểm tra is offered only after the take is saved and the transcript is
  // settled. The card renders this gate's hint and disables the action; the
  // handler repeats the guard so a stale click can never commit a game check.
  const checkGate = drillCheckGate({
    hasTake: activeTake !== null,
    hasTarget:
      range?.source === 'segment' &&
      activeSegment !== null &&
      dictationWordCount(activeSegment.text) > 0,
    ready: state.aiProvider.ready,
    supported: liveSupported,
    status: liveTranscript.status,
    text: liveTranscript.text,
    error: liveTranscript.error,
  });

  /**
   * Kiểm tra: diff the settled Máy nghe transcript against the target with the
   * shared Nghe chép engine, then commit exactly one game check. Nothing here
   * auto-commits on recording stop, and an empty transcript is a no-op.
   */
  const handleCheck = useCallback(() => {
    if (
      // An engine error makes the words checkable while the take still runs.
      recorder.active ||
      !checkGate.canCheck ||
      checkResult !== null ||
      range === null ||
      range.source !== 'segment' ||
      activeSegment === null
    ) {
      return;
    }
    const result = buildDrillCheckResult({
      target: activeSegment.text,
      transcript: liveTranscript.text,
      ignoreEdgeExtras:
        dictationIgnoreEdgeExtrasPreference.ignoreEdgeExtras,
    });
    if (result === null) {
      return;
    }
    setCheckResult(result);
    markChecked();
    // The single panel-level useDictationGame instance dedupes by
    // `videoId + segment.id`, so a sentence already counted in Nghe chép does
    // not count again here (and vice versa) in this panel session.
    dictationGame.onChecked(
      {
        videoId: view.videoId,
        segment: activeSegment,
        result,
        bypass: null,
      },
      rewardSentenceKey(view.videoId, activeSegment.id, mode),
    );
  }, [
    activeSegment,
    checkGate.canCheck,
    checkResult,
    dictationGame.onChecked,
    dictationIgnoreEdgeExtrasPreference.ignoreEdgeExtras,
    liveTranscript.text,
    markChecked,
    mode,
    range,
    recorder.active,
    view.videoId,
  ]);

  /**
   * Thử lại: one take at a time — record over the same sentence. The saved take
   * is deliberately kept until the new take saves: if the mic, permission or
   * hardware fails mid-retry, the previous take survives. Only the transcript
   * and diff are cleared here.
   */
  const handleRetry = () => {
    // A retry that failed on the microphone keeps the take; like Ghi âm, it
    // can simply be tried again.
    const recovering = drill.state.phase === 'error' && !recorder.micBlocked;
    if (
      !canRecord ||
      recorder.active ||
      range === null ||
      (drill.state.phase !== 'reviewing' && !recovering) ||
      activeTake === null
    ) {
      return;
    }
    if (recovering) {
      drill.micGranted();
    }
    takePlayback.cancel();
    liveTranscript.clear();
    setCheckResult(null);
    // A boss page still behind its strike opens on this tap (ruling W2), and
    // nothing records under it: Thử lại records once the page is closed.
    const pageOpensNow = bossPageOpensNow(
      dictationGame.enabled ? dictationGame.scripture : null,
      sentenceReward,
      checkResult !== null,
    );
    if (!pageOpensNow) void recorder.start();
  };

  /** Nghe chép's Thử lại: no replay under a boss page that opens on it. */
  const handleDictationRetry = () => {
    dictation.retry({
      silent: bossPageOpensNow(
        dictationGame.enabled ? dictationGame.scripture : null,
        sentenceReward,
        dictation.entry?.status === 'checked',
      ),
    });
  };

  /** Câu sau: the shared nav row; the next riff stays silent. */
  const handleNext = () => {
    if (nextRiffId === null) {
      return;
    }
    navigateToRiff(nextRiffId);
  };

  /** Bỏ qua: advance before or after a take; no progress write. */
  const handleSkip = () => {
    if (nextRiffId === null) {
      return;
    }
    navigateToRiff(nextRiffId);
  };

  /** Câu trước: mirror Nghe chép's row; the previous riff stays silent. */
  const handlePrevious = () => {
    if (previousRiffId === null) {
      return;
    }
    navigateToRiff(previousRiffId);
  };

  const resetForRangeChange = (): boolean => {
    if (recorder.active) {
      toast.info('Đang thu — dừng bản ghi trước khi đổi mốc.');
      return false;
    }
    takePlayback.cancel();
    clearTakes();
    drill.cancel();
    return true;
  };

  const handleSetPointA = () => {
    if (resetForRangeChange()) {
      void session.setPointA();
    }
  };
  const handleSetPointB = () => {
    if (resetForRangeChange()) {
      void session.setPointB();
    }
  };
  const handleNudgePoint = (which: 'a' | 'b', deltaMs: number) => {
    if (resetForRangeChange()) {
      session.nudgePoint(which, deltaMs);
    }
  };
  const handlePlayManual = () => {
    if (recorder.active) {
      return;
    }
    takePlayback.cancel();
    clearTakes();
    if (range) {
      drill.startRiff(range.id);
    }
    void session.playManual();
  };
  const handleSaveMark = () => {
    if (resetForRangeChange()) {
      void session.saveMark();
    }
  };
  const handleSelectMark = (markId: string) => {
    if (resetForRangeChange()) {
      void session.selectMark(markId);
    }
  };

  return {
    drill,
    recorder,
    takePlayback,
    liveTranscript: {
      ...liveTranscript,
      ready: state.aiProvider.ready,
      supported: liveSupported,
    },
    clearLiveTranscript: liveTranscript.clear,
    activeTake,
    canRecord,
    checkGate,
    checkResult,
    previousRiffId,
    handleCheck,
    handleSelectRiff,
    /** Open a sentence without playing it. */
    handleFocusRiff: navigateToRiff,
    handlePlay,
    handlePlayTake,
    handleRecord,
    handleRetry,
    handleDictationRetry,
    handleNext,
    handlePrevious,
    handleSkip,
    handleSetPointA,
    handleSetPointB,
    handleNudgePoint,
    handlePlayManual,
    handleSaveMark,
    handleSelectMark,
  };
}
