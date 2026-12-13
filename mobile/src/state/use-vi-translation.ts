/**
 * VI translation state for Xem (#181/#182): resolves the effective
 * route from the stored settings snapshot + AI configuration, then
 * loads rows from exactly one engine per run —
 *   youtube: whole VI track (native VI → `tlang=vi`), cached 7 days;
 *   ai:      active sentence + up to 3 upcoming, per-sentence AI with
 *            the 30-day persistent cache (explicit AI never falls back);
 *   auto-ai: native VI track → AI window → `tlang=vi`, with the AI
 *            failure disclosed in the fallback hint.
 * Inert (`off`, no fetch, no rows kept) unless `enabled` — the Player
 * only enables it in Xem, so Nghe chép/Luyện never see VI text. The
 * active sentence drives AI windows as playback advances; YouTube
 * rows cover the whole transcript from one fetch. EN transcript and
 * progress are never touched by a translation failure.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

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
  resolveAiTranslateConfig,
  type AiConfigResolution,
  type AiSettingsSnapshot,
} from '@/state/ai-config';
import {
  resolveMobileTranslation,
  type MobileTranslationSettings,
  type ViPhase,
  type ViRowSource,
} from '@/state/translation-view';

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
  retry: () => void;
  /**
   * Drop this video's YouTube VI cache and refetch (Dịch sheet action,
   * YouTube-sourced rows only). Resolves `false` when removal failed.
   */
  clearVideoCache: () => Promise<boolean>;
};

export function useViTranslation(input: {
  storage: RiffStorage;
  videoId: string;
  enSegments: readonly Segment[];
  activeSegmentId: string | null;
  enabled: boolean;
  settings: MobileTranslationSettings & AiSettingsSnapshot;
}): ViTranslationState {
  const { storage, videoId, enSegments, activeSegmentId, enabled, settings } =
    input;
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
  const [aiConfig, setAiConfig] = useState<AiConfigResolution | null>(null);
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

  // Probe the AI configuration whenever the snapshot changes; the route
  // (auto-ai vs plain YouTube) depends on it. Runs only while enabled.
  useEffect(() => {
    if (!enabled) {
      setAiConfig(null);
      return;
    }
    let cancelled = false;
    void resolveAiTranslateConfig({
      storage,
      settings: { aiProvider, aiModel, aiEffort, aiManualBaseUrl },
      sessionId,
    }).then((resolution) => {
      if (!cancelled) setAiConfig(resolution);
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
    sessionId,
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
        aiConfig?.configured ?? false,
      ),
    [
      aiConfig?.configured,
      preferAiOverOnDevice,
      preferVietnameseCaptions,
      translationEnabled,
      translationSource,
    ],
  );

  const active = enabled && resolution.route !== 'off';
  const route = resolution.route;

  const applyYouTubeTrack = useCallback(
    (
      record: ViCacheRecord,
      rowSource: 'youtube' | 'youtube-fallback',
      kind: AiFailureKind | null,
    ) => {
      setCues(record.segments);
      setAiRows(new Map());
      setTranslated(record.translated);
      setFailureReason(null);
      setAiFailureKind(kind);
      setSource(rowSource);
      setPhase('ready');
    },
    [],
  );

  useEffect(() => {
    if (!active) {
      setPhase('off');
      setSource(null);
      setTranslated(null);
      setFailureReason(null);
      setAiFailureKind(null);
      setCues(null);
      setAiRows(new Map());
      return;
    }
    // Still probing AI configuration: claim no engine yet.
    if (aiConfig === null) {
      setPhase('loading');
      setSource(null);
      setCues(null);
      setAiRows(new Map());
      return;
    }

    let cancelled = false;
    setPhase('loading');
    setFailureReason(null);
    setAiFailureKind(null);
    // Never keep showing the previous engine's rows while refetching.
    setCues(null);
    setAiRows(new Map());
    setTranslated(null);

    const runAiWindow = async (activeId: string | null) => {
      if (activeId === null || aiConfig.config === null) {
        return { rows: new Map<string, string>(), activeFailure: null };
      }
      return runAiSentenceWindow({
        segments: enSegments,
        activeId,
        config: aiConfig.config,
        deps: {
          ensureLoaded: () => ensureAiTranslationCacheLoaded(storage, videoId),
          persist: (key, text) =>
            persistAiTranslation(storage, videoId, key, text),
        },
      });
    };

    const applyAiRows = (rows: ReadonlyMap<string, string>) => {
      setAiRows(rows);
      setCues(null);
      setTranslated(null);
      setFailureReason(null);
      setAiFailureKind(null);
      setSource('ai');
      setPhase('ready');
    };

    const applyYouTubeError = (reason: TranscriptFailureReason) => {
      setFailureReason(reason);
      setSource('youtube');
      setPhase('error');
    };

    void (async () => {
      if (route === 'youtube') {
        setSource('youtube');
        const load = await loadViTrack(videoId, preferVietnameseCaptions);
        if (cancelled) return;
        if (load.ok) applyYouTubeTrack(load.record, 'youtube', null);
        else applyYouTubeError(load.reason);
        return;
      }

      if (route === 'ai') {
        setSource('ai');
        if (!aiConfig.configured || aiConfig.config === null) {
          setAiFailureKind(aiConfig.failureKind ?? 'not-configured');
          setPhase('error');
          return;
        }
        const run = await runAiWindow(activeSegmentId);
        if (cancelled) return;
        if (run.activeFailure !== null) {
          setAiFailureKind(run.activeFailure);
          setPhase('error');
          return;
        }
        applyAiRows(run.rows);
        return;
      }

      // route === 'auto-ai': native VI → AI → tlang (disclosed).
      setSource(null);
      let heldTrack: ViCacheRecord | null = null;
      if (preferVietnameseCaptions) {
        const nativeLoad = await loadViTrack(videoId, true);
        if (cancelled) return;
        if (nativeLoad.ok && !nativeLoad.record.translated) {
          applyYouTubeTrack(nativeLoad.record, 'youtube', null);
          return;
        }
        if (nativeLoad.ok) heldTrack = nativeLoad.record;
      }

      // No active sentence yet (gap before the first cue): serve the
      // YouTube track plainly; the AI window runs once one is active.
      const run =
        activeSegmentId === null ? null : await runAiWindow(activeSegmentId);
      if (cancelled) return;
      if (
        run !== null &&
        activeSegmentId !== null &&
        run.activeFailure === null &&
        run.rows.has(activeSegmentId)
      ) {
        applyAiRows(run.rows);
        return;
      }
      const kind: AiFailureKind | null =
        run === null ? null : (run.activeFailure ?? 'empty');
      const fallbackSource =
        kind === null ? 'youtube' : 'youtube-fallback';
      if (heldTrack !== null) {
        applyYouTubeTrack(heldTrack, fallbackSource, kind);
        return;
      }
      const tlang = await loadViTrack(videoId, preferVietnameseCaptions);
      if (cancelled) return;
      if (tlang.ok) applyYouTubeTrack(tlang.record, fallbackSource, kind);
      else applyYouTubeError(tlang.reason);
    })();

    return () => {
      cancelled = true;
    };
    // enSegments is memoized by the mounted player; activeSegmentId and
    // the config identity drive AI windows.
  }, [
    active,
    activeSegmentId,
    aiConfig,
    applyYouTubeTrack,
    enSegments,
    preferVietnameseCaptions,
    retryNonce,
    route,
    storage,
    videoId,
  ]);

  const youtubeRows = useMemo<ReadonlyMap<string, string>>(() => {
    if (!active || cues === null) return new Map();
    return segmentTranslationsFromCues(enSegments, cues);
  }, [active, cues, enSegments]);

  const bySegmentId: ReadonlyMap<string, string> =
    active && source === 'ai' ? aiRows : youtubeRows;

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

  return {
    phase: active ? phase : 'off',
    source: active ? source : null,
    translated: active ? translated : null,
    failureReason: active ? failureReason : null,
    aiFailureKind: active ? aiFailureKind : null,
    providerLabel: aiConfig?.providerLabel ?? 'AI',
    bySegmentId,
    retry,
    clearVideoCache,
  };
}
