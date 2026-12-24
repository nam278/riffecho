/**
 * Video identity, transcript and failure actions. Chrome-free: callers pass
 * already-validated replies into these methods.
 */

import type { StoreApi } from 'zustand';

import type { VideoState } from '@/lib/messages';

import { defaultManualDraft, isAwayStatus, type PanelStatus } from '../rules';
import {
  metaFromRecord,
  metaFromTranscript,
  pickActiveSegmentId,
  resetRiffDataForVideoChange,
} from './initial';
import type { RiffActions, RiffData, RiffStore } from './types';

type Set = StoreApi<RiffStore>['setState'];
type Get = StoreApi<RiffStore>['getState'];

type VideoActions = Pick<
  RiffActions,
  | 'applyVideoState'
  | 'markNoYouTubeTab'
  | 'markContentUnavailable'
  | 'markRouteError'
  | 'resetForVideoChange'
  | 'beginTranscriptLoad'
  | 'applyTranscript'
  | 'applyCachedTranscript'
  | 'applyTranscriptFailure'
>;

/**
 * The panel lost sight of its video: keep the session for when it comes back.
 * With no session there is nothing to keep, so start clean.
 */
function setAside(
  state: RiffData,
  overrides: Partial<RiffData> & Pick<RiffData, 'status'>,
): Partial<RiffData> {
  const away: Partial<RiffData> = {
    routeError: null,
    paused: true,
    isAd: false,
    isLive: false,
    transcriptLoading: false,
    loopPhase: 'idle',
    ...overrides,
  };
  if (state.videoId === null) {
    return resetRiffDataForVideoChange(state, away);
  }
  // The clock stays where the learner left it, whatever the tab in front says:
  // a clock back at zero would move the session to another sentence.
  delete away.currentTimeMs;
  delete away.durationMs;
  return away;
}

export function createVideoActions(set: Set, get: Get): VideoActions {
  // After the state itself, whose reset for a new video clears the name.
  const rememberName = ({ videoId, title, channel }: VideoState) => {
    if (!videoId || typeof title !== 'string' || title === '') return;
    const known = get().playerName;
    if (known?.videoId === videoId && known.title === title) return;
    set({
      playerName: {
        videoId,
        title,
        channel: typeof channel === 'string' ? channel : '',
      },
    });
  };

  const actions: VideoActions = {
    applyVideoState(videoState) {
      const state = get();
      const tabId = videoState.tabId;
      const videoId = videoState.videoId;
      const currentTimeMs = Math.max(
        0,
        Math.round(Number.isFinite(videoState.currentTime) ? videoState.currentTime * 1000 : 0),
      );
      const durationMs = Math.max(
        0,
        Math.round(Number.isFinite(videoState.duration) ? videoState.duration * 1000 : 0),
      );
      const noVideo = !videoState.hasVideo || videoId === null;

      if (noVideo) {
        const player = {
          currentTimeMs,
          durationMs,
          paused: videoState.paused,
          isAd: videoState.isAd,
          isLive: videoState.isLive,
        };
        if (state.status === 'no-video' && state.tabId === tabId) {
          set(
            state.videoId === null
              ? player
              : { ...player, currentTimeMs: state.currentTimeMs, durationMs: state.durationMs },
          );
          return { reset: false };
        }

        set(setAside(state, { status: 'no-video', tabId, ...player }));
        return { reset: state.videoId === null };
      }

      // Back on the same video, the session in memory is the session. Without
      // a transcript there is none worth keeping, so load again.
      const away = isAwayStatus(state.status);
      const worthKeeping = state.segments !== null || state.failure !== null;
      const identityChanged =
        state.videoId !== videoId ||
        ((away || state.tabId !== tabId) && !worthKeeping);

      if (identityChanged) {
        set({
          ...resetRiffDataForVideoChange(state, {
            status: videoState.isLive ? 'live-unsupported' : 'loading',
            tabId,
            videoId,
            currentTimeMs,
            durationMs,
            paused: videoState.paused,
            isAd: videoState.isAd,
            isLive: videoState.isLive,
            transcriptLoading: !videoState.isLive,
          }),
        });
        return { reset: true };
      }

      set({
        tabId,
        // During an ad the element reports the ad's own clock.
        ...(videoState.isAd ? {} : { currentTimeMs, durationMs }),
        paused: videoState.paused,
        isAd: videoState.isAd,
        isLive: videoState.isLive,
        // Another tab showing this video has none of this one's loop.
        ...(state.tabId !== tabId ? { loopPhase: 'idle' as const } : {}),
        ...(away
          ? {
              status: state.segments ? ('ready' as const) : ('manual' as const),
              routeError: null,
            }
          : {}),
        ...(videoState.isLive && state.status !== 'live-unsupported'
          ? {
              status: 'live-unsupported' as const,
              transcriptLoading: false,
              segments: null,
              video: null,
              failure: null,
              activeSegmentId: null,
              rangeSource: 'segment' as const,
              manualDraft: { aMs: null, bMs: null },
            }
          : {}),
      });
      return { reset: false };
    },

    markNoYouTubeTab() {
      const state = get();
      if (state.status === 'no-youtube-tab') {
        return;
      }
      set(setAside(state, { status: 'no-youtube-tab' }));
    },

    markContentUnavailable() {
      const state = get();
      if (state.status === 'content-unavailable') {
        return;
      }
      set(setAside(state, { status: 'content-unavailable' }));
    },

    markRouteError(code) {
      set(setAside(get(), { status: 'error', routeError: code }));
    },

    resetForVideoChange() {
      const state = get();
      set({
        ...resetRiffDataForVideoChange(state, {
          status: 'loading',
          transcriptLoading: true,
        }),
      });
    },

    beginTranscriptLoad(videoId) {
      const state = get();
      if (state.videoId !== videoId || state.isLive) {
        return;
      }
      set({
        status: 'loading',
        transcriptLoading: true,
        failure: null,
        routeError: null,
        segments: null,
        video: null,
        activeSegmentId: null,
        activeMarkId: null,
        rangeSource: 'segment',
        manualDraft: { aMs: null, bMs: null },
        loopPhase: 'idle',
      });
    },

    applyTranscript(result) {
      const state = get();
      if (state.videoId !== result.videoId) {
        return;
      }
      if (result.segments.length === 0) {
        get().applyTranscriptFailure('empty-track');
        return;
      }

      const fresh = {
        segments: result.segments,
        video: metaFromTranscript(result),
        durationMs:
          result.durationMs > 0 ? Math.round(result.durationMs) : state.durationMs,
      };
      // A quiet refresh of what is already shown changes the text only: the
      // sentence, the A/B marks and the running pass are the learner's.
      if (state.segments !== null) {
        set({
          ...fresh,
          activeSegmentId: pickActiveSegmentId(
            result.segments,
            state.activeSegmentId,
          ),
        });
        return;
      }

      const activeSegmentId = pickActiveSegmentId(
        result.segments,
        state.progress.activeSegmentId,
      );
      set({
        ...fresh,
        status: 'ready',
        failure: null,
        routeError: null,
        transcriptLoading: false,
        activeSegmentId,
        activeMarkId: null,
        rangeSource: 'segment',
        manualDraft: { aMs: null, bMs: null },
        loopPhase: 'idle',
        progress: {
          ...state.progress,
          activeSegmentId,
          lastOpenedAt: Date.now(),
        },
      });
    },

    applyCachedTranscript(record) {
      const state = get();
      if (state.videoId !== record.videoId) {
        return;
      }
      if (record.transcript.segments.length === 0) {
        get().applyTranscriptFailure('empty-track');
        return;
      }

      const activeSegmentId = pickActiveSegmentId(
        record.transcript.segments,
        state.progress.activeSegmentId,
      );
      set({
        status: 'ready',
        segments: record.transcript.segments,
        video: metaFromRecord(record),
        failure: null,
        routeError: null,
        transcriptLoading: false,
        durationMs: record.durationMs > 0 ? Math.round(record.durationMs) : state.durationMs,
        activeSegmentId,
        activeMarkId: null,
        rangeSource: 'segment',
        manualDraft: { aMs: null, bMs: null },
        loopPhase: 'idle',
        progress: {
          ...state.progress,
          activeSegmentId,
          lastOpenedAt: Date.now(),
        },
      });
    },

    applyTranscriptFailure(reason) {
      const state = get();
      const manual = reason !== 'no-video' && reason !== 'live-unsupported';
      const draft = manual ? defaultManualDraft(state.currentTimeMs, state.durationMs) : { aMs: null, bMs: null };
      const status: PanelStatus =
        reason === 'no-video'
          ? 'no-video'
          : reason === 'live-unsupported'
            ? 'live-unsupported'
            : 'manual';

      set({
        status,
        failure: reason,
        routeError: null,
        transcriptLoading: false,
        segments: null,
        videoId: reason === 'no-video' ? null : state.videoId,
        video: reason === 'live-unsupported' ? state.video : null,
        activeSegmentId: null,
        activeMarkId: null,
        rangeSource: manual ? 'manual' : 'segment',
        manualDraft: draft,
        loopPhase: 'idle',
        progress: { ...state.progress, activeSegmentId: null },
      });
    },
  };

  return {
    ...actions,
    applyVideoState(videoState) {
      const result = actions.applyVideoState(videoState);
      rememberName(videoState);
      return result;
    },
  };
}
