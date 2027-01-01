/**
 * VI translation state for Xem (#181/#182): resolves the effective
 * route from the stored settings snapshot + a key-presence AI probe,
 * then loads rows from exactly one engine —
 *   youtube: whole VI track (native VI → `tlang=vi`), cached 7 days;
 *   ai:      active sentence + up to 3 upcoming, per-sentence AI with
 *            the 90-day persistent cache on mobile (explicit AI never
 *            falls back);
 *   auto-ai: native VI track → AI window → `tlang=vi`, with the AI
 *            failure disclosed in the fallback hint.
 *
 * Two effects, deliberately decoupled (review fix): the YouTube track
 * loads once per video/route/preference — sentence changes never clear
 * or refetch it — while the AI window effect keys on the active
 * sentence and only resolves the model catalog when an AI route
 * actually runs. The probe decides "configured" from key presence
 * alone, so `auto` without Ưu tiên AI performs no AI network traffic.
 * A silent gap between sentences changes nothing: the window keeps the
 * last sentence, its source and its rows. A fallback only fills the rows
 * the AI has not translated; an AI line is never replaced.
 * Inert (`off`, no fetch, no rows kept) unless `enabled`. The Player
 * enables it in Xem, in Luyện for the active sentence + list rows, and
 * in Nghe chép only while the current answer is exposed (checked or
 * revealed): dictation sends the active sentence alone, with no context
 * and no upcoming prefetch. EN transcript and progress are never
 * touched by a translation failure.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { createAiSessionId, type AiFailureKind } from '@riff/lib/ai';
import type { Segment, TranscriptFailureReason } from '@riff/lib/messages';
import type { RiffStorage } from '@riff/lib/storage';
import { segmentTranslationsFromCues } from '@riff/lib/translation';

import { mobileStorageArea } from '@/platform/storage';
import {
  clearViTranslationCacheForVideo,
  loadViTrack,
  type ViCacheRecord,
} from '@/platform/vi-translation';
import {
  ensureAiTranslationCacheLoaded,
  persistAiTranslation,
} from '@/state/ai-translation-cache';
import { runAiSentenceWindow } from '@/state/ai-translate-run';
import {
  probeAiConfigured,
  resolveAiTranslateConfig,
  type AiProbeResolution,
  type AiSettingsSnapshot,
} from '@/state/ai-config';
import {
  resolveMobileTranslation,
  type MobileTranslationSettings,
  type ViPhase,
  type ViRowSource,
} from '@/state/translation-view';

export type ViTranslationMode = 'watch' | 'practice' | 'dictation';

export type ViTranslationState = {
  phase: ViPhase;
  /** Which engine produced `bySegmentId` (null while probing/loading). */
  source: ViRowSource | null;
  /** YouTube only: `true` = tlang=vi, `false` = native VI track. */
  translated: boolean | null;
  failureReason: TranscriptFailureReason | null;
  aiFailureKind: AiFailureKind | null;
  providerLabel: string;
  /** EN segment id → VI text for every covered sentence. */
  bySegmentId: ReadonlyMap<string, string>;
  /**
   * Rows with a translation request in flight: the active sentence while
   * its first translation is still pending. Empty when inert or settled.
   */
  pending: ReadonlySet<string>;
  retry: () => void;
  /**
   * Drop this video's YouTube VI cache and refetch (Dịch sheet action,
   * YouTube-sourced rows only). Resolves `false` when removal failed.
   */
  clearVideoCache: () => Promise<boolean>;
};

const EMPTY_PENDING: ReadonlySet<string> = new Set();

type HeldTrack = {
  record: ViCacheRecord | null;
  reason: TranscriptFailureReason | null;
  settled: boolean;
};

const UNSETTLED_HELD: HeldTrack = { record: null, reason: null, settled: false };

export function useViTranslation(input: {
  storage: RiffStorage;
  videoId: string;
  enSegments: readonly Segment[];
  activeSegmentId: string | null;
  enabled: boolean;
  /**
   * watch: active + 3 upcoming prefetch + previous/next context.
   * practice: same window around the practiced sentence (the transcript is
   *   already visible, so the list can show VI rows too).
   * dictation: exposed sentence only, no context, no prefetch.
   * Defaults to watch.
   */
  mode?: ViTranslationMode;
  settings: MobileTranslationSettings & AiSettingsSnapshot;
}): ViTranslationState {
  const { storage, videoId, enSegments, enabled, settings } = input;
  const mode = input.mode ?? 'watch';
  const includeContext = mode !== 'dictation';
  const prefetchUpcoming = mode !== 'dictation';
  const lastActiveRef = useRef<{ videoId: string; id: string } | null>(null);
  if (!enabled) lastActiveRef.current = null;
  else if (input.activeSegmentId !== null) {
    lastActiveRef.current = { videoId, id: input.activeSegmentId };
  }
  /** The sentence being translated: the last one heard, through gaps. */
  const activeSegmentId =
    lastActiveRef.current?.videoId === videoId
      ? lastActiveRef.current.id
      : null;
  const [retryNonce, setRetryNonce] = useState(0);
  const [phase, setPhase] = useState<ViPhase>('off');
  const [source, setSource] = useState<ViRowSource | null>(null);
  const [translated, setTranslated] = useState<boolean | null>(null);
  const [failureReason, setFailureReason] =
    useState<TranscriptFailureReason | null>(null);
  const [aiFailureKind, setAiFailureKind] = useState<AiFailureKind | null>(
    null,
  );
  const [cues, setCues] = useState<readonly Segment[] | null>(null);
  const [aiRows, setAiRows] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const [aiProbe, setAiProbe] = useState<AiProbeResolution | null>(null);
  const [heldTrack, setHeldTrack] = useState<HeldTrack>(UNSETTLED_HELD);
  const [nativeApplied, setNativeApplied] = useState(false);
  const sessionId = useMemo(() => createAiSessionId(), []);

  const {
    translationEnabled,
    translationSource,
    preferVietnameseCaptions,
    preferAiOverOnDevice,
    aiProvider,
    aiModel,
    aiEffort,
    aiManualBaseUrl,
  } = settings;

  // Key-presence probe only (no catalog fetch): decides whether `auto`
  // may route to auto-ai. Runs while enabled; the full catalog config
  // resolves lazily inside the AI window effect.
  useEffect(() => {
    if (!enabled) {
      setAiProbe(null);
      return;
    }
    let cancelled = false;
    void probeAiConfigured({
      storage,
      settings: { aiProvider, aiModel, aiEffort, aiManualBaseUrl },
    }).then((resolution) => {
      if (!cancelled) setAiProbe(resolution);
    });
    return () => {
      cancelled = true;
    };
  }, [
    aiEffort,
    aiManualBaseUrl,
    aiModel,
    aiProvider,
    enabled,
    storage,
  ]);

  const resolution = useMemo(
    () =>
      resolveMobileTranslation(
        {
          translationEnabled,
          translationSource,
          preferVietnameseCaptions,
          preferAiOverOnDevice,
        },
        aiProbe?.configured ?? false,
      ),
    [
      aiProbe?.configured,
      preferAiOverOnDevice,
      preferVietnameseCaptions,
      translationEnabled,
      translationSource,
    ],
  );

  const active = enabled && resolution.route !== 'off';
  const route = resolution.route;
  const trackRoute =
    route === 'youtube' ? 'youtube' : route === 'auto-ai' ? 'auto-ai' : 'none';
  const aiRoute =
    route === 'ai' ? 'ai' : route === 'auto-ai' ? 'auto' : 'none';
  const probeSettled = aiProbe !== null;

  const applyYouTubeTrack = useCallback(
    (
      record: ViCacheRecord,
      rowSource: 'youtube' | 'youtube-fallback',
      kind: AiFailureKind | null,
    ) => {
      setCues(record.segments);
      setTranslated(record.translated);
      setFailureReason(null);
      setAiFailureKind(kind);
      setSource(rowSource);
      setPhase('ready');
    },
    [],
  );

  const applyYouTubeError = useCallback(
    (reason: TranscriptFailureReason) => {
      setFailureReason(reason);
      setSource('youtube');
      setPhase('error');
    },
    [],
  );

  const mergeAiRows = useCallback((rows: ReadonlyMap<string, string>) => {
    setAiRows((previous) => {
      const next = new Map(previous);
      for (const [id, text] of rows) next.set(id, text);
      return next;
    });
    setCues(null);
    setTranslated(null);
    setFailureReason(null);
    setAiFailureKind(null);
    setSource('ai');
    setPhase('ready');
  }, []);

  // Inert outside Xem / when translation is off: drop every row.
  useEffect(() => {
    if (active) return;
    setPhase('off');
    setSource(null);
    setTranslated(null);
    setFailureReason(null);
    setAiFailureKind(null);
    setCues(null);
    setAiRows(new Map());
    setHeldTrack(UNSETTLED_HELD);
    setNativeApplied(false);
  }, [active]);

  // YouTube track effect: keyed on video/route/preference/retry ONLY —
  // never on the active sentence, so rows stay put across boundaries.
  useEffect(() => {
    if (!active || !probeSettled || trackRoute === 'none') return;
    let cancelled = false;
    setPhase('loading');
    setFailureReason(null);
    setAiFailureKind(null);
    setCues(null);
    setAiRows(new Map());
    setTranslated(null);
    setHeldTrack(UNSETTLED_HELD);
    setNativeApplied(false);

    void (async () => {
      if (trackRoute === 'youtube') {
        setSource('youtube');
        const load = await loadViTrack(videoId, preferVietnameseCaptions);
        if (cancelled) return;
        if (load.ok) applyYouTubeTrack(load.record, 'youtube', null);
        else applyYouTubeError(load.reason);
        return;
      }
      // auto-ai: one load with the learner's preference. A native VI
      // track wins outright; anything else is held as the disclosed
      // fallback until the AI window decides.
      setSource(null);
      const load = await loadViTrack(videoId, preferVietnameseCaptions);
      if (cancelled) return;
      if (load.ok && !load.record.translated) {
        applyYouTubeTrack(load.record, 'youtube', null);
        setNativeApplied(true);
        setHeldTrack({ record: load.record, reason: null, settled: true });
      } else if (load.ok) {
        setHeldTrack({ record: load.record, reason: null, settled: true });
      } else {
        setHeldTrack({ record: null, reason: load.reason, settled: true });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    active,
    applyYouTubeError,
    applyYouTubeTrack,
    preferVietnameseCaptions,
    probeSettled,
    retryNonce,
    trackRoute,
    videoId,
  ]);

  // AI window effect: keyed on the active sentence. Resolves the full
  // catalog config lazily (memoized per provider) only on AI routes.
  // Previous rows stay visible while the next window is in flight.
  useEffect(() => {
    if (!active || !probeSettled || aiRoute === 'none') return;
    if (aiRoute === 'auto' && nativeApplied) return;
    if (aiRoute === 'auto' && !heldTrack.settled) return;

    let cancelled = false;

    const applyFallback = (kind: AiFailureKind) => {
      if (heldTrack.record !== null) {
        applyYouTubeTrack(heldTrack.record, 'youtube-fallback', kind);
      } else if (heldTrack.reason !== null) {
        applyYouTubeError(heldTrack.reason);
      } else {
        setPhase('loading');
      }
    };

    void (async () => {
      if (aiRoute === 'ai') {
        setSource('ai');
        setCues(null);
        setTranslated(null);
        setFailureReason(null);
        if (aiProbe === null || !aiProbe.configured) {
          setAiFailureKind(aiProbe?.failureKind ?? 'not-configured');
          setPhase('error');
          return;
        }
        if (activeSegmentId === null) {
          // Gap before the first cue: keep any prefetched rows as-is.
          setAiFailureKind(null);
          setPhase('ready');
          return;
        }
        setPhase('loading');
      } else {
        // auto-ai: keep any AI rows from earlier sentences visible
        // while this window runs; the bar shows the loading hint.
        setPhase('loading');
        setFailureReason(null);
        if (activeSegmentId === null) {
          if (heldTrack.record !== null) {
            applyYouTubeTrack(heldTrack.record, 'youtube', null);
          } else if (heldTrack.reason !== null) {
            applyYouTubeError(heldTrack.reason);
          }
          return;
        }
      }

      const full = await resolveAiTranslateConfig({
        storage,
        settings: { aiProvider, aiModel, aiEffort, aiManualBaseUrl },
        sessionId,
      });
      if (cancelled) return;
      if (!full.configured || full.config === null) {
        const kind = full.failureKind ?? 'no-model';
        if (aiRoute === 'ai') {
          setAiFailureKind(kind);
          setPhase('error');
        } else {
          applyFallback(kind);
        }
        return;
      }

      const run = await runAiSentenceWindow({
        segments: enSegments,
        activeId: activeSegmentId as string,
        config: full.config,
        deps: {
          ensureLoaded: () => ensureAiTranslationCacheLoaded(storage, videoId),
          persist: (key, text) =>
            persistAiTranslation(storage, videoId, key, text),
        },
        includeContext,
        prefetchUpcoming,
      });
      if (cancelled) return;

      if (run.activeFailure === null && run.rows.has(activeSegmentId)) {
        mergeAiRows(run.rows);
        return;
      }
      const kind: AiFailureKind = run.activeFailure ?? 'empty';
      if (aiRoute === 'ai') {
        setAiFailureKind(kind);
        setPhase('error');
      } else {
        applyFallback(kind);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    active,
    activeSegmentId,
    aiEffort,
    aiManualBaseUrl,
    aiModel,
    aiProvider,
    aiProbe,
    aiRoute,
    applyYouTubeError,
    applyYouTubeTrack,
    enSegments,
    heldTrack,
    includeContext,
    mergeAiRows,
    nativeApplied,
    prefetchUpcoming,
    probeSettled,
    retryNonce,
    sessionId,
    storage,
    videoId,
  ]);

  const youtubeRows = useMemo<ReadonlyMap<string, string>>(() => {
    if (!active || cues === null) return new Map();
    return segmentTranslationsFromCues(enSegments, cues);
  }, [active, cues, enSegments]);

  const bySegmentId = useMemo<ReadonlyMap<string, string>>(() => {
    if (!active) return youtubeRows;
    if (source === 'ai') return aiRows;
    return aiRows.size === 0
      ? youtubeRows
      : new Map([...youtubeRows, ...aiRows]);
  }, [active, aiRows, source, youtubeRows]);

  const retry = useCallback(() => setRetryNonce((n) => n + 1), []);

  const clearVideoCache = useCallback(async (): Promise<boolean> => {
    try {
      await clearViTranslationCacheForVideo(mobileStorageArea, videoId);
    } catch {
      return false;
    }
    setRetryNonce((n) => n + 1);
    return true;
  }, [videoId]);

  const probing = active && !probeSettled;
  const pending = useMemo<ReadonlySet<string>>(() => {
    if (!active || activeSegmentId === null) return EMPTY_PENDING;
    const loading = probing || phase === 'loading';
    if (!loading || bySegmentId.has(activeSegmentId)) return EMPTY_PENDING;
    return new Set([activeSegmentId]);
  }, [active, activeSegmentId, bySegmentId, phase, probing]);

  return {
    phase: probing ? 'loading' : active ? phase : 'off',
    source: probing ? null : active ? source : null,
    translated: active ? translated : null,
    failureReason: active ? failureReason : null,
    aiFailureKind: active ? aiFailureKind : null,
    providerLabel: aiProbe?.providerLabel ?? 'AI',
    bySegmentId,
    pending,
    retry,
    clearVideoCache,
  };
}
