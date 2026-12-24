/**
 * Playback commands for the side panel: play/stop one riff, seek, rate and
 * select a sentence. Every command carries the resolved tab id.
 */

import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';

import {
  isCommandResponse,
  isRouteError,
} from '@/app/sidepanel/guards';
import { sendRouteMessage } from '@/app/sidepanel/messaging';
import { persistProgressNow } from '@/app/sidepanel/progress';
import {
  commandErrorMessage,
  oneShotPlayback,
  selectLoopRange,
  useRiffStore,
  type LoopRange,
} from '@/app/sidepanel/store';
import type { Msg } from '@/lib/messages';

export function useRiffPlayback() {
  const stopRiff = useCallback(async () => {
    const state = useRiffStore.getState();
    useRiffStore.getState().setLoopPhase('idle');
    if (state.tabId === null) {
      return;
    }
    await sendRouteMessage({ type: 'STOP', tabId: state.tabId });
  }, []);

  const sendPlay = useCallback(
    async (range: LoopRange, rate: number): Promise<boolean> => {
      const state = useRiffStore.getState();
      const message: Msg = {
        type: 'PLAY_RIFF',
        tabId: state.tabId ?? undefined,
        ...oneShotPlayback(range, rate),
      };
      const response = await sendRouteMessage(message);

      if (response === null) {
        toast.error('Không kết nối được tab YouTube — tải lại tab rồi thử lại.');
        return false;
      }
      if (isRouteError(response)) {
        if (response.error === 'no-youtube-tab') {
          useRiffStore.getState().markNoYouTubeTab();
        } else {
          toast.error('Không gửi được lệnh — tải lại tab YouTube rồi thử lại.');
        }
        return false;
      }
      if (!isCommandResponse(response)) {
        toast.error('Phản hồi lạ từ content script.');
        return false;
      }
      if (!response.ok) {
        toast.error(commandErrorMessage(response.error));
        return false;
      }
      return true;
    },
    [],
  );

  const playRiff = useCallback(async () => {
    const state = useRiffStore.getState();
    if (state.isAd) {
      toast.info('Đang quảng cáo — thử lại sau vài giây.');
      return;
    }
    if (state.isLive || state.status === 'live-unsupported') {
      toast.error('Video live chưa hỗ trợ.');
      return;
    }
    if (state.videoId === null || state.status === 'loading' || state.transcriptLoading) {
      return;
    }

    const range = selectLoopRange(state);
    if (!range) {
      toast.error('Chọn một câu hoặc đặt đủ A/B trước.');
      return;
    }

    const ok = await sendPlay(range, state.rate);
    if (ok) {
      useRiffStore.getState().setLoopPhase('playing');
    }
  }, [sendPlay]);

  /**
   * Play a riff exactly once without the learner gap. A/B/A uses this for the
   * two original passes; completion is still reported as `LOOP_PHASE done`.
   * `rateOverride` lets Nghe chép keep its local 0.75x/1x without touching the
   * saved Luyện rate.
   */
  const playRangeOnce = useCallback(
    async (
      startMs: number,
      endMs: number,
      rateOverride?: number,
    ): Promise<boolean> => {
      const state = useRiffStore.getState();
      const rate = rateOverride ?? state.rate;
      if (
        state.tabId === null ||
        state.isAd ||
        state.isLive ||
        state.status === 'live-unsupported' ||
        !Number.isFinite(startMs) ||
        !Number.isFinite(endMs) ||
        !Number.isFinite(rate) ||
        endMs <= startMs
      ) {
        return false;
      }

      const range: LoopRange = {
        id: `aba_${Math.round(startMs)}_${Math.round(endMs)}`,
        startMs: Math.max(0, Math.round(startMs)),
        endMs: Math.max(0, Math.round(endMs)),
        source: 'segment',
      };
      const ok = await sendPlay(range, rate);
      if (ok) {
        useRiffStore.getState().setLoopPhase('playing');
      }
      return ok;
    },
    [sendPlay],
  );

  /**
   * One saved take = one attempt (v1.33). The legacy `good`/`again` status and
   * `goodCount` are left untouched; there is no rating step any more.
   */
  const recordAttempt = useCallback((riffId: string) => {
    useRiffStore.getState().recordTakeAttempt(riffId);
    void persistProgressNow();
  }, [persistProgressNow]);

  /**
   * STOP that pauses nothing. During an ad it also withdraws the pause an
   * earlier STOP left waiting for the end of the ad.
   */
  const releaseVideo = useCallback(async () => {
    const { tabId } = useRiffStore.getState();
    if (tabId === null) {
      return;
    }
    await sendRouteMessage({ type: 'STOP', tabId, keepPlaying: true });
  }, []);

  /**
   * End a pass without pausing a video no pass is playing. An ad reports the
   * running pass as stopped while the content script still means to replay it,
   * so `idle` does not mean there is nothing to end.
   */
  const stopLoopIfNeeded = useCallback(async () => {
    if (useRiffStore.getState().loopPhase !== 'idle') {
      await stopRiff();
      return;
    }
    await releaseVideo();
  }, [releaseVideo, stopRiff]);

  /**
   * Select and persist a sentence without playing it. The guided card uses
   * this after Câu trước/Câu sau/Bỏ qua so the next step is "Nghe mẫu",
   * never an automatic riff the learner did not ask for.
   */
  const focusRiff = useCallback(
    async (segmentId: string) => {
      const state = useRiffStore.getState();
      if (!state.segments?.some((segment) => segment.id === segmentId)) {
        return;
      }

      // Always: a pass an ad suspended reads as idle here.
      await stopRiff();
      useRiffStore.getState().selectRiff(segmentId);
      await persistProgressNow();
    },
    [stopRiff],
  );

  const selectRiff = useCallback(
    async (segmentId: string) => {
      const state = useRiffStore.getState();
      if (!state.segments?.some((segment) => segment.id === segmentId)) {
        return;
      }

      await focusRiff(segmentId);
      await playRiff();
    },
    [focusRiff, playRiff],
  );

  const seekToSegment = useCallback(
    async (segmentId: string) => {
      const state = useRiffStore.getState();
      const segment = state.segments?.find((item) => item.id === segmentId);
      if (!segment) {
        return;
      }

      await stopLoopIfNeeded();
      useRiffStore.getState().selectRiff(segmentId);
      await persistProgressNow();

      const after = useRiffStore.getState();
      // The video may have changed while progress was being written; never
      // seek a stale timestamp in the new video.
      if (
        after.videoId !== state.videoId ||
        !after.segments?.some((item) => item.id === segmentId)
      ) {
        return;
      }
      const response = await sendRouteMessage({
        type: 'SEEK_TO',
        tabId: after.tabId ?? undefined,
        timeMs: segment.startMs,
        play: true,
      });
      if (response === null) {
        toast.error('Không kết nối được tab YouTube — tải lại tab rồi thử lại.');
        return;
      }
      if (isRouteError(response)) {
        if (response.error === 'no-youtube-tab') {
          useRiffStore.getState().markNoYouTubeTab();
        } else {
          toast.error('Không gửi được lệnh — tải lại tab YouTube rồi thử lại.');
        }
        return;
      }
      if (!isCommandResponse(response)) {
        toast.error('Phản hồi lạ từ content script.');
        return;
      }
      if (!response.ok) {
        toast.error(commandErrorMessage(response.error));
      }
    },
    [stopLoopIfNeeded],
  );

  const setRate = useCallback((rate: number) => {
    useRiffStore.getState().setRate(rate);
  }, []);

  const commitRate = useCallback((rate: number) => {
    useRiffStore.getState().setRate(rate);
    const state = useRiffStore.getState();
    if (state.videoId === null || state.tabId === null) {
      return;
    }

    void sendRouteMessage({
      type: 'SET_RATE',
      tabId: state.tabId,
      rate: state.rate,
    }).then((response) => {
      if (response === null || isRouteError(response)) {
        return;
      }
      if (isCommandResponse(response) && !response.ok) {
        toast.error(commandErrorMessage(response.error));
      }
    });
  }, []);

  const setVideoRate = useCallback((rate: number) => {
    const state = useRiffStore.getState();
    if (state.tabId === null) {
      return;
    }

    void sendRouteMessage({
      type: 'SET_RATE',
      tabId: state.tabId,
      rate,
    }).then((response) => {
      if (response === null || isRouteError(response)) {
        return;
      }
      if (isCommandResponse(response) && !response.ok) {
        toast.error(commandErrorMessage(response.error));
      }
    });
  }, []);

  return useMemo(
    () => ({
      playRiff,
      playRangeOnce,
      stopRiff,
      stopLoopIfNeeded,
      releaseVideo,
      focusRiff,
      selectRiff,
      seekToSegment,
      recordAttempt,
      setRate,
      commitRate,
      setVideoRate,
    }),
    [
      playRiff,
      playRangeOnce,
      stopRiff,
      stopLoopIfNeeded,
      releaseVideo,
      focusRiff,
      selectRiff,
      seekToSegment,
      recordAttempt,
      setRate,
      commitRate,
      setVideoRate,
    ],
  );
}

export type RiffPlayback = ReturnType<typeof useRiffPlayback>;
