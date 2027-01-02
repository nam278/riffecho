/**
 * Side-panel orchestration. Composes shared state, drill wiring and the
 * cross-feature actions that need both (mode switch, sentence click, header
 * copy). `App.tsx` only wires the provider and renders the view.
 */

import { useCallback } from 'react';
import { toast } from 'sonner';

import { lessonPlaceNow, type LessonSaid } from '@/lib/lesson';
import { PRACTICE_MODE_CAPABILITIES, type PracticeMode } from '@/lib/modes';
import { captionTrackLabel } from '@/features/session/caption-track-label';
import { useBtwVoice } from '@/features/ai/hooks/useBtwVoice';
import { useSpeakingSettings } from '@/features/ai/hooks/useSpeakingSettings';
import { useDeviceSpeech } from '@/features/settings/hooks/useDeviceSpeech';
import { useLesson } from '@/features/lesson/hooks/useLesson';
import { useMicPolicyHandoff } from './hooks/useMicPolicyHandoff';
import { transcriptFailureCopy } from './rules';
import { usePanelDrill } from './use-panel-drill';
import { usePanelState } from './use-panel-state';

export function usePanelController(options: { inPageFrame: boolean }) {
  const state = usePanelState();
  const btwVoice = useBtwVoice({
    open: state.btw.open,
    draft: state.btw.conversation.draft,
    onDraftChange: state.btw.setDraft,
    disabled: state.btw.conversation.status === 'loading',
    surface: 'panel',
    inPageFrame: options.inPageFrame,
  });
  const drill = usePanelDrill(state, { inPageFrame: options.inPageFrame });
  const micHandoff = useMicPolicyHandoff({
    inPageFrame: options.inPageFrame,
  });
  // v1.33 Luyện tập tab: Settings probes the on-device pack and reads the Gemini
  // key itself, so it works while the drill is not mounted and while Gemini
  // is the preferred engine.
  const speakingSettings = useSpeakingSettings();
  const deviceSpeech = useDeviceSpeech();

  const {
    away,
    btw,
    closeSentenceExplain,
    dictation,
    lookup,
    mode,
    modeCapabilities,
    modePreference,
    presentVideoId,
    session,
    setJourneyOpen,
    setManualOpen,
    setQuizOpen,
    translation,
    translationPreference,
    view,
  } = state;
  const {
    clearLiveTranscript,
    drill: drillState,
    handleFocusRiff,
    handleSelectRiff,
    recorder,
    takePlayback,
  } = drill;

  const handleModeChange = (next: PracticeMode) => {
    if (next === mode) {
      return;
    }
    const nextCapabilities = PRACTICE_MODE_CAPABILITIES[next];
    const leavingDictation =
      modeCapabilities.dictation && !nextCapabilities.dictation;
    if (leavingDictation) {
      // Invalidate queued/in-flight one-pass playback, then stop whatever the
      // dictation pass already sent to the player. The hook cannot do the
      // STOP itself once the mode is gone.
      dictation.cancel();
      void session.stopRiff();
    }
    // A mode switch is a context change: drop any armed/recording take, stop
    // take audio and reset the drill, but never seek the video.
    takePlayback.cancel();
    clearLiveTranscript();
    recorder.reset();
    drillState.cancel();
    lookup.closeAll();
    closeSentenceExplain();
    btw.setOpen(false);
    setJourneyOpen(false);
    setManualOpen(false);
    setQuizOpen(false);
    modePreference.setMode(next);

    if (nextCapabilities.dictation) {
      // The dictation hook owns the STOP-then-PLAY handshake (it also cancels
      // a pending Luyện ad resume), so only stop when it has nothing to play.
      if (!view.segments || view.segments.length === 0) {
        void session.stopRiff();
      }
    } else if (nextCapabilities.continuousPlayback) {
      if (!leavingDictation) {
        // Luyện → Xem: stop its loop if one is running.
        void session.stopLoopIfNeeded();
      }
      // The last STOP: one sent during an ad would otherwise leave Xem
      // paused when the ad ends.
      void session.releaseVideo();
      // Xem should feel like YouTube, not inherit the riff practice speed.
      session.setVideoRate(1);
    } else {
      if (!leavingDictation) {
        // Luyện and Mẫu câu own the video: stop it where it is.
        void session.stopRiff();
      } else {
        // Restore the saved Luyện rate that Nghe chép never touched.
        session.setVideoRate(view.rate);
      }
    }
  };

  // The player's name for the video of the session, also while away from it.
  const named =
    view.playerName?.videoId === view.videoId ? view.playerName : null;
  const lesson = useLesson({
    active: modeCapabilities.phrases,
    videoId: view.videoId,
    title: named?.title || view.video?.title || null,
    channel: named?.channel || view.video?.channel || null,
    segments: view.segments,
    ai: state.aiConfig,
    loopPhase: view.loopPhase,
    isAd: view.isAd,
    playDisabled: state.controlsDisabled,
    rate: view.rate,
    playRangeOnce: session.playRangeOnce,
    stopRiff: session.stopRiff,
  });

  /** **Luyện nói**: that sentence in Luyện, silent and not recording. */
  const practise = (item: LessonSaid) => {
    const place = lessonPlaceNow(view.segments ?? [], item);
    handleModeChange('practice');
    if (place !== null) handleFocusRiff(place.segmentId);
  };

  const handleSegmentSelect = useCallback(
    (segmentId: string) => {
      if (modeCapabilities.dictation) {
        // Nghe chép rows enter the queue and play one pass; they must not run
        // the continuous seek or touch the saved Luyện progress.
        dictation.select(segmentId);
        return;
      }
      if (modeCapabilities.drill) {
        handleSelectRiff(segmentId);
        return;
      }
      if (recorder.active) {
        toast.info('Đang thu — dừng bản ghi trước khi tua.');
        return;
      }
      takePlayback.cancel();
      void session.seekToSegment(segmentId);
    },
    [
      dictation.select,
      handleSelectRiff,
      modeCapabilities.dictation,
      modeCapabilities.drill,
      recorder.active,
      session.seekToSegment,
      takePlayback.cancel,
    ],
  );

  const disabledReason = view.isAd
    ? 'Đang quảng cáo — tạm dừng luyện.'
    : view.isLive || view.status === 'live-unsupported'
      ? 'Video live chưa hỗ trợ.'
      : presentVideoId === null
        ? 'Mở một video YouTube để bắt đầu.'
        : null;

  const headerLoading =
    !view.video && (view.status === 'loading' || view.transcriptLoading);
  const showVideoHeader =
    !away && (view.video !== null || view.videoId !== null || headerLoading);
  const captionLabel = captionTrackLabel(
    view.status,
    view.video?.track ?? null,
  );
  const thumbnailUrl =
    view.video?.thumbnailUrl ??
    (view.videoId ? `https://i.ytimg.com/vi/${view.videoId}/mqdefault.jpg` : null);

  const failureCopy = view.failure ? transcriptFailureCopy(view.failure) : null;
  // The translation status bar follows the same exposure rule as the card: the
  // last checked/revealed answer stays visible beside the summary.
  const dictationExposed =
    modeCapabilities.dictation && dictation.exposed;
  const showTranslationStatus =
    !away &&
    !modeCapabilities.phrases &&
    (!modeCapabilities.dictation || dictationExposed) &&
    translationPreference.enabled &&
    (translation.action !== null ||
      translation.hint !== null ||
      (translation.label.length > 0 && translation.status !== 'ready'));

  const handleOpenManual = () => {
    if (view.status === 'manual') {
      document
        .getElementById('manual-ab-inline')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setManualOpen(true);
  };

  return {
    ...state,
    ...drill,
    lesson: { ...lesson, practise },
    btwVoice,
    inPageFrame: options.inPageFrame,
    speaking: {
      preferAi: speakingSettings.preferAi,
      setPreferAi: speakingSettings.setPreferAi,
      tinyasr: speakingSettings.tinyasr,
      setTinyasr: speakingSettings.setTinyasr,
      removeTinyasr: speakingSettings.removeTinyasr,
      tinyasrModel: speakingSettings.tinyasrModel,
      downloadTinyasr: speakingSettings.tinyasrModel.download,
      availability: deviceSpeech.availability,
      installSupported: deviceSpeech.installSupported,
      installing: deviceSpeech.installing,
      installFailed: deviceSpeech.installFailed,
      inPageFrame: options.inPageFrame,
      onOpenSidePanel: micHandoff.onRecordInSidePanel,
      install: () => {
        void deviceSpeech.install();
      },
      geminiKeyConfigured: speakingSettings.geminiKeyConfigured,
      geminiKeyReadFailed: speakingSettings.geminiKeyReadFailed,
      liveModelId: speakingSettings.liveModelId,
      chooseLiveModel: speakingSettings.chooseLiveModel,
    },
    onRecordInSidePanel: micHandoff.onRecordInSidePanel,
    handleModeChange,
    handleSegmentSelect,
    disabledReason,
    headerLoading,
    showVideoHeader,
    captionLabel,
    thumbnailUrl,
    failureCopy,
    showTranslationStatus,
    handleOpenManual,
  };
}

export type PanelController = ReturnType<typeof usePanelController>;
