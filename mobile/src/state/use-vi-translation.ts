/**
 * VI track state for Xem (#181): resolves the effective route from the
 * stored settings snapshot, loads the cached/fetched VI track, and maps
 * it onto the EN sentences with the shared `segmentTranslationsFromCues`.
 * Inert (`off`, no fetch, no cues kept) unless `enabled` — the Player
 * only enables it in Xem, so Nghe chép/Luyện never see VI text. Toggling
 * the Settings switch remounts the Player with a fresh snapshot, which
 * hides/shows VI immediately. An explicit AI source is `ai-unavailable`
 * in this phase: a clear hint, no request, no silent YouTube fallback.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Segment, TranscriptFailureReason } from '@riff/lib/messages';
import { segmentTranslationsFromCues } from '@riff/lib/translation';

import { mobileStorageArea } from '@/platform/storage';
import {
  clearViTranslationCacheForVideo,
  loadViTrack,
} from '@/platform/vi-translation';
import {
  resolveMobileTranslation,
  type MobileTranslationSettings,
  type ViPhase,
} from '@/state/translation-view';

export type ViTranslationState = {
  phase: ViPhase;
  /** `true` = tlang=vi machine translation, `false` = native VI track. */
  translated: boolean | null;
  failureReason: TranscriptFailureReason | null;
  /** EN segment id → VI text for every covered sentence. */
  bySegmentId: ReadonlyMap<string, string>;
  retry: () => void;
  /**
   * Drop this video's VI cache and refetch (Dịch sheet action). Resolves
   * `false` when the removal itself failed, so the sheet can surface it
   * instead of claiming success over a record that is still there.
   */
  clearVideoCache: () => Promise<boolean>;
};

export function useViTranslation(input: {
  videoId: string;
  enSegments: readonly Segment[];
  enabled: boolean;
  settings: MobileTranslationSettings;
}): ViTranslationState {
  const { videoId, enSegments, enabled, settings } = input;
  const [retryNonce, setRetryNonce] = useState(0);
  const [phase, setPhase] = useState<ViPhase>('off');
  const [translated, setTranslated] = useState<boolean | null>(null);
  const [failureReason, setFailureReason] =
    useState<TranscriptFailureReason | null>(null);
  const [cues, setCues] = useState<readonly Segment[] | null>(null);

  const resolution = useMemo(
    () => resolveMobileTranslation(settings),
    [
      settings.translationEnabled,
      settings.translationSource,
      settings.preferVietnameseCaptions,
      settings.preferAiOverOnDevice,
    ],
  );
  const active = enabled && resolution.route !== 'off';
  const preferNativeVi = settings.preferVietnameseCaptions;

  useEffect(() => {
    if (!active) {
      setPhase('off');
      setTranslated(null);
      setFailureReason(null);
      setCues(null);
      return;
    }
    if (resolution.route === 'ai-unavailable') {
      setPhase('ai-unavailable');
      setTranslated(null);
      setFailureReason(null);
      setCues(null);
      return;
    }
    let cancelled = false;
    setPhase('loading');
    setFailureReason(null);
    // Never keep showing the previous track while a refetch runs (e.g.
    // right after the sheet cleared this video's cache).
    setCues(null);
    setTranslated(null);
    void loadViTrack(videoId, preferNativeVi).then((load) => {
      if (cancelled) return;
      if (load.ok) {
        setCues(load.record.segments);
        setTranslated(load.record.translated);
        setPhase('ready');
      } else {
        setCues(null);
        setTranslated(null);
        setFailureReason(load.reason);
        setPhase('error');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [active, preferNativeVi, resolution.route, retryNonce, videoId]);

  const bySegmentId = useMemo<ReadonlyMap<string, string>>(() => {
    if (!active || cues === null) return new Map();
    return segmentTranslationsFromCues(enSegments, cues);
  }, [active, cues, enSegments]);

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
    translated: active ? translated : null,
    failureReason: active ? failureReason : null,
    bySegmentId,
    retry,
    clearVideoCache,
  };
}
