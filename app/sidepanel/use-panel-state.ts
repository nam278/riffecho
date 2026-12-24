/**
 * Shared side-panel state: mode, session, preferences, transcript-derived
 * values, lookup and translation. No UI actions here.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import {
  rewardSentenceKey,
  useSentenceReward,
} from '@/components/game/use-beat';
import { useAiConfig } from '@/features/ai/hooks/useAiConfig';
import { useAiProviderPreference } from '@/features/ai/hooks/useAiProviderPreference';
import { useBtwChat } from '@/features/ai/hooks/useBtwChat';
import { useBtwPreference } from '@/features/ai/hooks/useBtwPreference';
import { useDictation } from '@/features/dictation/hooks/useDictation';
import { useDictationIgnoreEdgeExtrasPreference } from '@/features/dictation/hooks/useDictationIgnoreEdgeExtrasPreference';
import { useDictationGame } from '@/features/dictation-game/hooks/useDictationGame';
import { useDictationGameLibraryAvailability } from '@/features/dictation-game/hooks/useDictationGameLibraryAvailability';
import { useDictationGamePreference } from '@/features/dictation-game/hooks/useDictationGamePreference';
import { useLookupPreference } from '@/features/lookup/hooks/useLookupPreference';
import { useTextLookup } from '@/features/lookup/hooks/useTextLookup';
import { createPanelLookup } from '@/features/lookup/panel-lookup';
import { requestSentenceExplanation } from '@/features/lookup/sentence-explain';
import { usePageSubtitlePreference } from '@/features/page-subtitle/hooks/usePageSubtitlePreference';
import { usePageSubtitleStylePreference } from '@/features/page-subtitle/hooks/usePageSubtitleStylePreference';
import { useProgressPersistence } from '@/features/session/hooks/useProgressPersistence';
import { useRiffSession } from '@/features/session/hooks/useRiffSession';
import { useThemePreference } from '@/features/settings/hooks/useThemePreference';
import { useAutoScrollPreference } from '@/features/transcript/hooks/useAutoScrollPreference';
import {
  clearPersistentAiTranslationCache,
  forgetAiTranslationVideo as forgetAiTranslationVideoCache,
} from '@/features/translation/ai-translation-cache';
import { useAiTranslationCachePersistence } from '@/features/translation/hooks/useAiTranslationCachePersistence';
import { useRiffTranslation } from '@/features/translation/hooks/useRiffTranslation';
import { useSegmentTranslations } from '@/features/translation/hooks/useSegmentTranslations';
import { useTranslationPreference } from '@/features/translation/hooks/useTranslationPreference';
import { PRACTICE_MODE_CAPABILITIES, playingSegmentId } from '@/lib/modes';
import { normalizeLookupText, type LookupAnchor } from '@/lib/lookup';
import {
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  resolveSentenceExplainRoute,
} from '@/lib/sentence-explain';
import {
  nextSegmentText,
  previousSegmentText,
  sentenceCell,
} from '@/lib/translation';

import { usePracticeModePreference } from './hooks/usePracticeModePreference';
import { sendRouteMessage } from './messaging';
import {
  countPracticed,
  nextSegmentId,
  selectActiveSegment,
  selectLoopRange,
} from './rules';
import { useRiffStore } from './store';

export function usePanelState() {
  const [manualOpen, setManualOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scriptureLibraryOpen, setScriptureLibraryOpen] = useState(false);
  const [journeyOpen, setJourneyOpen] = useState(false);
  const modePreference = usePracticeModePreference();
  const mode = modePreference.mode;
  const modeCapabilities = PRACTICE_MODE_CAPABILITIES[mode];
  const autoScrollPreference = useAutoScrollPreference();
  const pageSubtitlePreference = usePageSubtitlePreference();
  const pageSubtitleStylePreference =
    usePageSubtitleStylePreference(settingsOpen);
  const lookupPreference = useLookupPreference();
  const btwPreference = useBtwPreference();
  const session = useRiffSession(mode);
  useProgressPersistence();
  useAiTranslationCachePersistence();
  const {
    theme,
    style: themeStyle,
    resolved: resolvedTheme,
    setTheme,
    setStyle,
  } = useThemePreference();
  const translationPreference = useTranslationPreference();

  const view = useRiffStore(
    useShallow((state) => ({
      status: state.status,
      tabId: state.tabId,
      videoId: state.videoId,
      video: state.video,
      segments: state.segments,
      failure: state.failure,
      routeError: state.routeError,
      durationMs: state.durationMs,
      paused: state.paused,
      isAd: state.isAd,
      isLive: state.isLive,
      transcriptLoading: state.transcriptLoading,
      activeSegmentId: state.activeSegmentId,
      activeMarkId: state.activeMarkId,
      rangeSource: state.rangeSource,
      manualDraft: state.manualDraft,
      rate: state.rate,
      loopPhase: state.loopPhase,
      loopDoneCount: state.loopDoneCount,
      progress: state.progress,
    })),
  );

  // The sentence actually under the video clock, independent of the active
  // mode. A new Nghe chép session starts here, so entering from Xem does not
  // miss the sentence the learner is watching. The selector returns a string,
  // so the panel re-renders only when the playing sentence changes.
  const playingId = useRiffStore(
    useCallback(
      (state) => playingSegmentId(state.segments, state.currentTimeMs),
      [],
    ),
  );

  useEffect(() => {
    if (view.videoId === null || view.status !== 'ready') {
      setManualOpen(false);
    }
  }, [view.videoId, view.status]);

  const dictationGamePreference = useDictationGamePreference();
  const dictationIgnoreEdgeExtrasPreference =
    useDictationIgnoreEdgeExtrasPreference();
  const dictationGame = useDictationGame({
    enabled: dictationGamePreference.enabled,
  });
  // A check carries its sentence's name, so its reward is shown only there.
  const { mark: markChecked, shownOn: rewardShownOn } = useSentenceReward(
    dictationGame.reward,
  );

  // The journey drawer only exists while the game is on and its profile is
  // loaded; turning the game off never leaves a modal over the panel.
  useEffect(() => {
    if (!dictationGamePreference.enabled || dictationGame.profile === null) {
      setJourneyOpen(false);
    }
  }, [dictationGame.profile, dictationGamePreference.enabled]);

  // Tàng Kinh Các (#123) is read-only: the row reads the stored profile when
  // Settings opens, independent of `useDictationGame`, so it also works with
  // the game off. Opening it from Settings closes the dialog first, keeping one
  // modal surface at a time.
  const dictationGameLibraryAvailability =
    useDictationGameLibraryAvailability(settingsOpen);
  // Opening Tàng Kinh Các always leaves one modal surface: the settings row
  // and the Hành trình hand-off both close first.
  const openScriptureLibrary = useCallback(() => {
    setJourneyOpen(false);
    setSettingsOpen(false);
    setLibraryCardsOf(null);
    setScriptureLibraryOpen(true);
  }, []);
  // Hành trình's tier block opens the cards of its quyển; closing them goes
  // back there, with the focus on the block.
  const [libraryCardsOf, setLibraryCardsOf] = useState<number | null>(null);
  const [backFromCards, setBackFromCards] = useState(false);
  useEffect(() => {
    if (!journeyOpen) setBackFromCards(false);
  }, [journeyOpen]);
  const openScriptureCards = useCallback((volumeNumber: number) => {
    setJourneyOpen(false);
    setLibraryCardsOf(volumeNumber);
    setScriptureLibraryOpen(true);
  }, []);
  const changeScriptureLibraryOpen = useCallback(
    (open: boolean) => {
      setScriptureLibraryOpen(open);
      if (!open && libraryCardsOf !== null) {
        setLibraryCardsOf(null);
        setBackFromCards(true);
        setJourneyOpen(true);
      }
    },
    [libraryCardsOf],
  );
  // Quay lại luyện from those cards goes to practice: no hand-back.
  const backToPracticeFromLibrary = useCallback(() => {
    setJourneyOpen(false);
    setBackFromCards(false);
  }, []);

  const dictationGameLibrary = {
    available: dictationGameLibraryAvailability.available,
    summary: dictationGameLibraryAvailability.summary,
    open: openScriptureLibrary,
  };
  const dictation = useDictation({
    active: modeCapabilities.dictation,
    videoId: view.videoId,
    segments: view.segments,
    preferredSegmentId: playingId ?? view.activeSegmentId,
    ignoreEdgeExtras: dictationIgnoreEdgeExtrasPreference.ignoreEdgeExtras,
    playRangeOnce: session.playRangeOnce,
    stopRiff: session.stopRiff,
    setVideoRate: session.setVideoRate,
    isAd: view.isAd,
    onChecked: (event) => {
      markChecked();
      dictationGame.onChecked(
        event,
        rewardSentenceKey(event.videoId, event.segment.id, 'dictation'),
      );
    },
  });

  // Nghe chép hides every sentence until it is checked or revealed. Only that
  // exposed sentence may reach translation or selection lookup; the last
  // answered sentence stays exposed beside the summary, but /btw never runs
  // here.
  const dictationExposed =
    modeCapabilities.dictation && dictation.exposed;
  const aiProvider = useAiProviderPreference();
  const aiConfig = useAiConfig({
    enabled:
      (!modeCapabilities.dictation || dictationExposed) &&
      ((translationPreference.enabled &&
        (translationPreference.source === 'ai' ||
          (translationPreference.source === 'auto' &&
            translationPreference.preferAiOverOnDevice))) ||
        (!modeCapabilities.dictation && btwPreference.enabled)),
  });

  const range = useMemo(
    () => selectLoopRange(view),
    [
      view.activeMarkId,
      view.activeSegmentId,
      view.manualDraft,
      view.rangeSource,
      view.segments,
    ],
  );
  const practiced = countPracticed(view.progress, view.segments);
  const riffCount = view.segments?.length ?? 0;

  const controlsDisabled =
    view.isAd || view.isLive || view.status === 'live-unsupported' || view.videoId === null;
  const manualDisabled =
    controlsDisabled ||
    view.status === 'loading' ||
    view.transcriptLoading ||
    view.videoId === null;

  const activeSegment = useMemo(
    () => selectActiveSegment(view),
    [view.segments, view.activeSegmentId],
  );
  // Xem's view of the playing sentence. Nghe chép uses the same id to seed a
  // new session, but its concealed queue never renders it as playing text.
  const watchSegmentId = modeCapabilities.continuousPlayback ? playingId : null;
  const displayActiveId = modeCapabilities.continuousPlayback
    ? (watchSegmentId ?? view.activeSegmentId)
    : view.activeSegmentId;
  const displayActiveSegment = useMemo(
    () =>
      view.segments && displayActiveId
        ? (view.segments.find((segment) => segment.id === displayActiveId) ??
          null)
        : null,
    [displayActiveId, view.segments],
  );
  const sentenceName = rewardSentenceKey(
    view.videoId,
    modeCapabilities.dictation
      ? dictation.currentSegment?.id
      : activeSegment?.id,
    mode,
  );
  const sentenceReward = rewardShownOn(sentenceName);
  const btwChat = useBtwChat({
    videoId: view.videoId,
    ai: aiConfig,
    title: view.video?.title ?? null,
    channel: view.video?.channel ?? null,
    activeSegment: displayActiveSegment,
    segments: view.segments,
    systemPrompt: btwPreference.systemPrompt,
  });
  useEffect(() => {
    if (!btwPreference.enabled) {
      btwChat.setOpen(false);
    }
  }, [btwChat.setOpen, btwPreference.enabled]);

  // Sentence explanation offer (#236): multi-word transcript
  // selections route here instead of a lookup card when AI is
  // configured, including selections nested inside an existing
  // lookup card. Pause/resume mirrors the lookup-card #210 refs
  // below so the explain → lookup swap transfers ownership instead
  // of resuming between the two sheets.
  const [sentenceExplain, setSentenceExplain] = useState<{
    sentence: string;
    anchor: LookupAnchor;
    parentCardId: string | null;
  } | null>(null);
  const explainPausedVideoRef =
    useRef<{ tabId: number; videoId: string | null } | null>(null);
  const lookupPauseSeenRef = useRef<Set<string>>(new Set());
  // Resume-on-close (#210, owner 2026-12-13): set only when lookup itself
  // stopped a playing video; cleared (and resumed) when the last card
  // closes on the same tab/video.
  const lookupPausedVideoRef =
    useRef<{ tabId: number; videoId: string | null } | null>(null);
  const closeSentenceExplain = useCallback(() => {
    setSentenceExplain(null);
  }, []);
  const routeSelection = useCallback(
    async (
      text: string,
      anchor: LookupAnchor,
      parentCardId: string | null,
    ): Promise<'explain' | 'lookup' | 'drop'> => {
      if (!isSentenceLikeSelection(text)) return 'lookup';
      // Routing probe only: key presence (or manual endpoint + model),
      // never the model catalog — no network is initiated before the
      // learner taps Giải thích (#236 review).
      const configured = await aiConfig.probeConfigured();
      const current = normalizeLookupText(
        window.getSelection()?.toString() ?? '',
      );
      if (current !== normalizeLookupText(text)) return 'drop';
      if (
        resolveSentenceExplainRoute({ text, aiConfigured: configured }) ===
        'lookup'
      ) {
        return 'lookup';
      }
      if (lookupPreference.pauseVideoOnLookup && view.tabId !== null) {
        const state = useRiffStore.getState();
        if (state.loopPhase !== 'idle' || !state.paused) {
          explainPausedVideoRef.current = {
            tabId: view.tabId,
            videoId: state.videoId,
          };
        }
        if (state.loopPhase !== 'idle') {
          state.setLoopPhase('idle');
        }
        void sendRouteMessage({ type: 'STOP', tabId: view.tabId });
      }
      setSentenceExplain({
        sentence: normalizeSentenceSelection(text),
        anchor,
        parentCardId,
      });
      return 'explain';
    },
    [aiConfig, lookupPreference.pauseVideoOnLookup, view.tabId],
  );
  const lookupHookEnabled =
    lookupPreference.enabled &&
    (!modeCapabilities.dictation || dictationExposed);

  const lookupText = useCallback(
    (text: string) =>
      createPanelLookup(
        {
          translationEnabled: translationPreference.enabled,
          translationSource: translationPreference.source,
          preferAiOverOnDevice: translationPreference.preferAiOverOnDevice,
        },
        aiConfig,
      )(text),
    [
      aiConfig,
      translationPreference.enabled,
      translationPreference.preferAiOverOnDevice,
      translationPreference.source,
    ],
  );
  const lookup = useTextLookup({
    // Nghe chép exposes lookup only on the answer area after checking or
    // revealing; hidden sentences never get a lookup hook.
    enabled: lookupHookEnabled,
    selection: lookupPreference.selection,
    doubleClick: lookupPreference.doubleClick,
    autoOpen: lookupPreference.autoOpen,
    videoId: view.videoId,
    lookup: lookupText,
    onSelection: routeSelection,
    explainOpen: sentenceExplain !== null,
  });
  // #210: with "Dừng video khi tra từ" on, a lookup card that actually
  // opens (loading — preview chips do not count) pauses the video via
  // the routed STOP the playback hook already uses. Off leaves a playing
  // video running behind the card; the popup and the page-wide overlay
  // never pause (no panel session) — the page-subtitle strip pauses and
  // resumes on its own per the same toggle (hard rule 16 exception).
  const lookupCards = lookup.cards;
  // Explain → lookup swap (#236): hand the pause ownership to the
  // lookup resume path before closing, so playback never resumes
  // between the two cards.
  const lookupFromSentenceExplain = useCallback(() => {
    if (sentenceExplain === null) return;
    if (
      explainPausedVideoRef.current !== null &&
      lookupPausedVideoRef.current === null
    ) {
      lookupPausedVideoRef.current = explainPausedVideoRef.current;
    }
    explainPausedVideoRef.current = null;
    const { sentence, anchor, parentCardId } = sentenceExplain;
    setSentenceExplain(null);
    if (parentCardId === null) {
      lookup.submitRoot(sentence, anchor, false);
    } else {
      lookup.submitChild(parentCardId, sentence, anchor);
    }
  }, [lookup, sentenceExplain]);
  const explainSentence = useCallback(
    (signal?: AbortSignal) =>
      requestSentenceExplanation({
        ai: aiConfig,
        text: sentenceExplain?.sentence ?? '',
        signal,
      }),
    [aiConfig, sentenceExplain],
  );
  useEffect(() => {
    setSentenceExplain(null);
  }, [view.videoId]);
  useEffect(() => {
    if (!lookupHookEnabled) setSentenceExplain(null);
  }, [lookupHookEnabled]);
  const prevExplainOpenRef = useRef(false);
  useEffect(() => {
    const open = sentenceExplain !== null;
    const wasOpen = prevExplainOpenRef.current;
    prevExplainOpenRef.current = open;
    if (open || !wasOpen) return;
    const pausedFor = explainPausedVideoRef.current;
    explainPausedVideoRef.current = null;
    if (
      pausedFor !== null &&
      pausedFor.tabId === view.tabId &&
      pausedFor.videoId === view.videoId &&
      view.tabId !== null
    ) {
      void sendRouteMessage({
        type: 'SEEK_TO',
        tabId: pausedFor.tabId,
        timeMs: useRiffStore.getState().currentTimeMs,
        play: true,
      });
    }
  }, [sentenceExplain, view.tabId, view.videoId]);
  const pauseVideoOnLookup = lookupPreference.pauseVideoOnLookup;
  const lookupTabId = view.tabId;
  const lookupVideoId = view.videoId;
  useEffect(() => {
    if (lookupCards.length === 0) {
      lookupPauseSeenRef.current.clear();
      const pausedFor = lookupPausedVideoRef.current;
      lookupPausedVideoRef.current = null;
      if (
        pausedFor !== null &&
        pausedFor.tabId === lookupTabId &&
        pausedFor.videoId === lookupVideoId &&
        lookupTabId !== null
      ) {
        void sendRouteMessage({
          type: 'SEEK_TO',
          tabId: pausedFor.tabId,
          timeMs: useRiffStore.getState().currentTimeMs,
          play: true,
        });
      }
      return;
    }
    const seen = lookupPauseSeenRef.current;
    let fresh = false;
    for (const card of lookupCards) {
      if (card.status !== 'loading') continue;
      const key = `${card.id}:${card.generation}`;
      if (!seen.has(key)) {
        seen.add(key);
        fresh = true;
      }
    }
    if (!fresh || !pauseVideoOnLookup || lookupTabId === null) {
      return;
    }
    const state = useRiffStore.getState();
    if (state.loopPhase !== 'idle' || !state.paused) {
      lookupPausedVideoRef.current = {
        tabId: lookupTabId,
        videoId: state.videoId,
      };
    }
    if (state.loopPhase !== 'idle') {
      state.setLoopPhase('idle');
    }
    void sendRouteMessage({ type: 'STOP', tabId: lookupTabId });
  }, [lookupCards, lookupTabId, lookupVideoId, pauseVideoOnLookup]);
  // Hidden text is never sent to a translator. In Nghe chép only the exposed
  // sentence is a translation source.
  const translationSegment = modeCapabilities.dictation
    ? (dictationExposed ? dictation.currentSegment : null)
    : displayActiveSegment;
  const translationText =
    translationPreference.enabled &&
    translationSegment &&
    translationSegment.text.trim().length > 0
      ? translationSegment.text
      : null;
  // Nghe chép may hide the surrounding sentences, so they must never leave
  // the panel as context. The other modes can use the transcript's previous
  // and following sentences.
  const translationContext = modeCapabilities.dictation
    ? ''
    : previousSegmentText(
        view.segments ?? [],
        translationSegment?.id ?? null,
      );
  const translationContextAfter = modeCapabilities.dictation
    ? ''
    : nextSegmentText(view.segments ?? [], translationSegment?.id ?? null);
  // The stretch whose translated lines are this sentence's, not the playback
  // range: the list maps the same cells.
  const translationRange = translationSegment
    ? sentenceCell(view.segments ?? [], translationSegment)
    : null;
  const translation = useRiffTranslation({
    enabled:
      translationPreference.enabled &&
      (!modeCapabilities.dictation || dictationExposed),
    source: translationPreference.source,
    text: translationText,
    context: translationContext,
    contextAfter: translationContextAfter,
    range: translationRange,
    videoId: view.videoId,
    tabId: view.tabId,
    ai: aiConfig,
    preferVietnameseCaptions:
      translationPreference.preferVietnameseCaptions,
    preferAiOverOnDevice: translationPreference.preferAiOverOnDevice,
  });
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const handleVisibleChange = useCallback((ids: string[]) => {
    setVisibleIds(ids);
  }, []);
  const clearAiCache = useCallback(async () => {
    await clearPersistentAiTranslationCache();
  }, []);
  const forgetVideo = useCallback(async (videoId: string) => {
    await forgetAiTranslationVideoCache(videoId);
  }, []);
  const segmentTranslations = useSegmentTranslations({
    enabled: translationPreference.enabled && !modeCapabilities.dictation,
    source: translationPreference.source,
    preferAiOverOnDevice: translationPreference.preferAiOverOnDevice,
    preferVietnameseCaptions:
      translationPreference.preferVietnameseCaptions,
    resolvedSource: translation.activeSource,
    activeStatus: translation.status,
    activeFailure: translation.failureReason,
    activeAiFallback: translation.aiFallback,
    videoId: view.videoId,
    segments: modeCapabilities.dictation ? [] : (view.segments ?? []),
    activeId: modeCapabilities.dictation
      ? null
      : (displayActiveSegment?.id ?? null),
    visibleIds: modeCapabilities.dictation ? [] : visibleIds,
    youtubeCues: modeCapabilities.dictation ? null : translation.cues,
    youtubeFallbackCues: modeCapabilities.dictation
      ? null
      : translation.fallbackCues,
    youtubeCuesTranslated: modeCapabilities.dictation
      ? null
      : translation.cuesTranslated,
    activeTranslation: modeCapabilities.dictation
      ? null
      : translation.translation,
    ensureYoutubeFallback: translation.ensureYoutubeFallback,
    youtubeFallbackPending: translation.youtubeFallbackPending,
    ai: aiConfig,
  });
  const riffDurationMs = range ? range.endMs - range.startMs : 0;
  const nextRiffId = nextSegmentId(view.segments, view.activeSegmentId);

  return {
    modePreference,
    mode,
    modeCapabilities,
    autoScrollPreference,
    pageSubtitlePreference,
    pageSubtitleStylePreference,
    lookupPreference,
    btw: {
      enabled: btwPreference.enabled,
      setEnabled: btwPreference.setEnabled,
      systemPrompt: btwPreference.systemPrompt,
      setSystemPrompt: btwPreference.setSystemPrompt,
      resetSystemPrompt: btwPreference.resetSystemPrompt,
      ...btwChat,
    },
    session,
    theme,
    themeStyle,
    resolvedTheme,
    setTheme,
    setStyle,
    translationPreference,
    aiProvider,
    aiConfig,
    manualOpen,
    setManualOpen,
    settingsOpen,
    setSettingsOpen,
    view,
    dictation,
    dictationGame,
    markChecked,
    sentenceName,
    sentenceReward,
    dictationGamePreference,
    dictationGameLibrary,
    dictationIgnoreEdgeExtrasPreference,
    journeyOpen,
    setJourneyOpen,
    scriptureLibraryOpen,
    changeScriptureLibraryOpen,
    libraryCardsOf,
    openScriptureCards,
    backFromCards,
    backToPracticeFromLibrary,
    openScriptureLibrary,
    range,
    practiced,
    riffCount,
    activeSegment,
    controlsDisabled,
    manualDisabled,
    watchSegmentId,
    lookup,
    sentenceExplain,
    closeSentenceExplain,
    lookupFromSentenceExplain,
    explainSentence,
    translation,
    segmentTranslations,
    riffDurationMs,
    nextRiffId,
    handleVisibleChange,
    clearAiCache,
    forgetVideo,
  };
}

export type PanelState = ReturnType<typeof usePanelState>;
