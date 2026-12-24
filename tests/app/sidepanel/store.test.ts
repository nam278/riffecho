import { describe, expect, it } from 'vitest';

import type {
  Segment,
  TranscriptResult,
  VideoState,
} from '@/lib/messages';
import type { Progress, VideoRecord } from '@/lib/storage';
import {
  canStartRecording,
  clampRate,
  commandErrorMessage,
  countPracticed,
  createDefaultProgress,
  createRiffStore,
  freshPointMs,
  isManualRangeValid,
  loopStoppedMessage,
  nextAttemptState,
  nextSegmentId,
  normalizeLoopRange,
  oneShotPlayback,
  planTranscriptLoad,
  pollTabId,
  previousSegmentId,
  selectLoopRange,
  setDraftPoint,
  shouldLoadAfterAd,
  shouldLoadVideoNow,
  captionLoadFailed,
  transcriptFailureCopy,
} from '@/app/sidepanel/store';

const VIDEO_ID = 'dQw4w9WgXcQ';
const NEXT_VIDEO_ID = 'bbbbbbbbbbb';

const SEGMENTS: Segment[] = [
  { id: 'seg_1000', startMs: 1000, endMs: 5000, text: 'the first riff' },
  { id: 'seg_6000', startMs: 6000, endMs: 10000, text: 'the second riff' },
];

function videoState(overrides: Partial<VideoState> = {}): VideoState {
  return {
    tabId: 7,
    videoId: VIDEO_ID,
    currentTime: 12,
    duration: 120,
    paused: true,
    hasVideo: true,
    isLive: false,
    isAd: false,
    tabVisible: true,
    ...overrides,
  };
}

function transcript(
  overrides: Partial<Extract<TranscriptResult, { ok: true }>> = {},
): Extract<TranscriptResult, { ok: true }> {
  return {
    ok: true,
    videoId: VIDEO_ID,
    title: 'A talk',
    channel: 'A channel',
    durationMs: 120_000,
    thumbnailUrl: 'https://i.ytimg.com/vi/x/mqdefault.jpg',
    track: 'manual',
    lang: 'en',
    format: 'srv3',
    segments: SEGMENTS,
    parserVersion: 2,
    ...overrides,
  };
}

function readyStore() {
  const store = createRiffStore();
  store.getState().applyVideoState(videoState());
  store.getState().setProgress(createDefaultProgress());
  store.getState().applyTranscript(transcript());
  return store;
}

function progressWith(overrides: Partial<Progress> = {}): Progress {
  return { ...createDefaultProgress(0), ...overrides };
}

const CACHED_RECORD: VideoRecord = {
  videoId: VIDEO_ID,
  title: 'A talk',
  channel: 'A channel',
  durationMs: 120_000,
  thumbnailUrl: 'https://i.ytimg.com/vi/x/mqdefault.jpg',
  transcript: {
    segments: SEGMENTS,
    track: 'manual',
    format: 'srv3',
    lang: 'en',
    fetchedAt: 1,
    parserVersion: 2,
  },
};

describe('side-panel store defaults', () => {
  it('starts from the one-shot playback defaults', () => {
    const state = createRiffStore().getState();

    expect(state.status).toBe('loading');
    expect(state.rate).toBe(1);
    expect(state.loopPhase).toBe('idle');
    expect(state.progressReady).toBe(false);
  });
});

describe('playback and manual range rules', () => {
  it('builds a one-pass playback request with no gap', () => {
    expect(oneShotPlayback({ startMs: 1000, endMs: 5000 }, 1.25)).toEqual({
      startMs: 1000,
      endMs: 5000,
      rate: 1.25,
      repeats: 1,
      gapMs: 0,
    });
  });

  it('keeps B at least 500ms after A', () => {
    expect(normalizeLoopRange(1000, 1200, 10_000)).toEqual({
      startMs: 1000,
      endMs: 1500,
    });
  });

  it('clamps both points inside the video', () => {
    expect(normalizeLoopRange(9800, 12_000, 10_000)).toEqual({
      startMs: 9500,
      endMs: 10_000,
    });
  });

  it('rejects media shorter than the minimum riff', () => {
    expect(normalizeLoopRange(0, 5000, 400)).toBeNull();
  });

  it('pushes B when A is set past the old end', () => {
    expect(setDraftPoint({ aMs: 1000, bMs: 3000 }, 'a', 2800, 10_000)).toEqual({
      aMs: 2800,
      bMs: 3300,
    });
  });

  it('pushes B to A + 500ms when B is set too early', () => {
    expect(setDraftPoint({ aMs: 1000, bMs: 3000 }, 'b', 1200, 10_000)).toEqual({
      aMs: 1000,
      bMs: 1500,
    });
  });

  it('reports invalid manual drafts', () => {
    expect(isManualRangeValid({ aMs: null, bMs: 3000 })).toBe(false);
    expect(isManualRangeValid({ aMs: 1000, bMs: 1200 })).toBe(false);
    expect(isManualRangeValid({ aMs: 1000, bMs: 1500 })).toBe(true);
  });
});

describe('session transitions', () => {
  it('resets on the first video identity and reports the reset', () => {
    const store = createRiffStore();
    const result = store.getState().applyVideoState(videoState());

    expect(result).toEqual({ reset: true });
    expect(store.getState().status).toBe('loading');
    expect(store.getState().videoId).toBe(VIDEO_ID);
    expect(store.getState().transcriptLoading).toBe(true);
  });

  it('updates the clock without resetting for the same video', () => {
    const store = readyStore();
    const result = store.getState().applyVideoState(videoState({ currentTime: 20.5 }));

    expect(result).toEqual({ reset: false });
    expect(store.getState().currentTimeMs).toBe(20_500);
    expect(store.getState().segments).toHaveLength(2);
  });

  it('clears transcript and loop data when the video changes, keeping preferences', () => {
    const store = readyStore();
    store.getState().setRate(1.25);
    store.getState().addLoopMark({ id: 'mark_1000_5000', startMs: 1000, endMs: 5000 });

    const result = store
      .getState()
      .applyVideoState(videoState({ tabId: 9, videoId: NEXT_VIDEO_ID }));

    const state = store.getState();
    expect(result).toEqual({ reset: true });
    expect(state.status).toBe('loading');
    expect(state.tabId).toBe(9);
    expect(state.videoId).toBe(NEXT_VIDEO_ID);
    expect(state.segments).toBeNull();
    expect(state.progress.loopMarks).toHaveLength(0);
    expect(state.activeSegmentId).toBeNull();
    expect(state.progressReady).toBe(false);
    expect(state.rate).toBe(1.25);
  });

  it('pins the polled tab only while the mic permission page is open', () => {
    expect(pollTabId({ permissionPageOpen: false, tabId: 7 })).toBeUndefined();
    expect(pollTabId({ permissionPageOpen: true, tabId: 7 })).toBe(7);
    expect(pollTabId({ permissionPageOpen: true, tabId: null })).toBeUndefined();
  });

  it('tracks whether the mic permission page is open', () => {
    const store = createRiffStore();
    expect(store.getState().permissionPageOpen).toBe(false);
    store.getState().setPermissionPageOpen(true);
    expect(store.getState().permissionPageOpen).toBe(true);
  });

  it('sets the session aside when the tab has no player', () => {
    const store = readyStore();
    store.getState().applyVideoState(videoState({ hasVideo: false, videoId: null }));

    expect(store.getState().status).toBe('no-video');
    expect(store.getState().videoId).toBe(VIDEO_ID);
    expect(store.getState().segments).toEqual(SEGMENTS);
  });

  it('starts clean with no player and no session to keep', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().applyVideoState(videoState({ hasVideo: false, videoId: null }));
    store.getState().markNoYouTubeTab();

    expect(store.getState().status).toBe('no-youtube-tab');
    // Still loading when it left: nothing to show again, so it loads anew.
    expect(store.getState().applyVideoState(videoState())).toEqual({ reset: true });
  });

  it.each([
    ['another tab', () => 'markNoYouTubeTab' as const],
    ['a dead content script', () => 'markContentUnavailable' as const],
  ])('shows the session again after %s', (_, leave) => {
    const store = readyStore();
    const active = store.getState().activeSegmentId;
    store.getState()[leave()]();

    expect(store.getState().applyVideoState(videoState())).toEqual({ reset: false });
    expect(store.getState().status).toBe('ready');
    expect(store.getState().activeSegmentId).toBe(active);
  });

  it('keeps the manual A/B fallback through a routing error', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().applyTranscriptFailure('no-captions');
    const draft = store.getState().manualDraft;
    store.getState().markRouteError('route-failed');

    expect(store.getState().applyVideoState(videoState())).toEqual({ reset: false });
    expect(store.getState().status).toBe('manual');
    expect(store.getState().routeError).toBeNull();
    expect(store.getState().manualDraft).toEqual(draft);
  });

  it('turns a live video into live-unsupported without loading captions', () => {
    const store = createRiffStore();
    const result = store
      .getState()
      .applyVideoState(videoState({ isLive: true, duration: Number.POSITIVE_INFINITY }));

    expect(result.reset).toBe(true);
    expect(store.getState().status).toBe('live-unsupported');
    expect(store.getState().transcriptLoading).toBe(false);
  });
});

describe('transcript application', () => {
  it('selects the persisted segment when it still exists, else the first', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store
      .getState()
      .setProgress(progressWith({ activeSegmentId: 'seg_6000' }));
    store.getState().applyTranscript(transcript());

    expect(store.getState().activeSegmentId).toBe('seg_6000');
    expect(store.getState().progress.activeSegmentId).toBe('seg_6000');
    expect(selectLoopRange(store.getState())).toMatchObject({
      id: 'seg_6000',
      startMs: 6000,
      endMs: 10_000,
      source: 'segment',
    });
  });

  it('falls back to the first segment when the saved id carries no time', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store
      .getState()
      .setProgress(progressWith({ activeSegmentId: 'mark_gone' }));
    store.getState().applyTranscript(transcript());

    expect(store.getState().activeSegmentId).toBe('seg_1000');
  });

  it('ignores a stale transcript for another video', () => {
    const store = readyStore();
    store.getState().applyTranscript(transcript({ videoId: NEXT_VIDEO_ID }));

    expect(store.getState().videoId).toBe(VIDEO_ID);
    expect(store.getState().segments).toHaveLength(2);
  });

  it('turns an empty track into manual mode', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().setProgress(createDefaultProgress());
    store.getState().applyTranscript(transcript({ segments: [] }));

    expect(store.getState().status).toBe('manual');
    expect(store.getState().failure).toBe('empty-track');
  });
});

describe('manual A/B fallback', () => {
  it('starts a usable draft around the current time when captions fail', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState({ currentTime: 20, duration: 60 }));
    store.getState().setProgress(createDefaultProgress());
    store.getState().applyTranscriptFailure('no-captions');

    const state = store.getState();
    expect(state.status).toBe('manual');
    expect(state.failure).toBe('no-captions');
    expect(state.rangeSource).toBe('manual');
    expect(state.manualDraft).toEqual({ aMs: 20_000, bMs: 25_000 });
    expect(selectLoopRange(state)).toEqual({
      id: 'manual_20000_25000',
      startMs: 20_000,
      endMs: 25_000,
      source: 'manual',
    });
  });

  it('still offers manual A/B for blocked and login-required videos', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().setProgress(createDefaultProgress());

    for (const reason of ['blocked', 'login-required'] as const) {
      store.getState().applyTranscriptFailure(reason);
      expect(store.getState().status).toBe('manual');
      expect(store.getState().failure).toBe(reason);
      expect(transcriptFailureCopy(reason).description).toContain('A/B');
    }
  });

  it('tells captions that failed to load from a video without any', () => {
    expect(captionLoadFailed(null)).toBe(false);
    expect(captionLoadFailed('no-captions')).toBe(false);
    for (const reason of [
      'blocked',
      'login-required',
      'empty-track',
      'parse-failed',
      'fetch-failed',
    ] as const) {
      expect(captionLoadFailed(reason)).toBe(true);
    }
  });

  it('keeps live videos out of manual mode', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().setProgress(createDefaultProgress());
    store.getState().applyTranscriptFailure('live-unsupported');

    expect(store.getState().status).toBe('live-unsupported');
    expect(store.getState().manualDraft).toEqual({ aMs: null, bMs: null });
    expect(selectLoopRange(store.getState())).toBeNull();
  });

  it('moves and nudges points without breaking the 500ms span', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState({ currentTime: 20, duration: 60 }));
    store.getState().applyTranscriptFailure('no-captions');

    store.getState().setManualPoint('a', 26_000);
    expect(store.getState().manualDraft).toEqual({ aMs: 26_000, bMs: 26_500 });

    store.getState().nudgeManualPoint('a', -100);
    expect(store.getState().manualDraft).toEqual({ aMs: 25_900, bMs: 26_500 });
  });

  it('rejects a manual loop with a missing or too-short draft', () => {
    const store = readyStore();
    store.getState().setManualPoint('a', 1000);
    store.getState().setManualPoint('b', 1200);

    expect(store.getState().manualDraft.bMs).toBe(1500);
    expect(selectLoopRange(store.getState())).not.toBeNull();

    store.getState().setManualPoint('a', null);
    expect(selectLoopRange(store.getState())).toBeNull();
  });
});

describe('riff selection and saved marks', () => {
  it('persists the active segment id into Progress', () => {
    const store = readyStore();
    store.getState().selectRiff('seg_6000');

    expect(store.getState().activeSegmentId).toBe('seg_6000');
    expect(store.getState().rangeSource).toBe('segment');
    expect(store.getState().progress.activeSegmentId).toBe('seg_6000');
  });

  it('ignores a segment that is not in the transcript', () => {
    const store = readyStore();
    store.getState().selectRiff('seg_999999');

    expect(store.getState().activeSegmentId).toBe('seg_1000');
  });

  it('adds, dedupes, selects and removes loop marks', () => {
    const store = readyStore();
    store.getState().setManualPoint('a', 2000);
    store.getState().setManualPoint('b', 4000);

    store.getState().addLoopMark({ id: 'mark_2000_4000', startMs: 2000, endMs: 4000 });
    expect(store.getState().progress.loopMarks).toHaveLength(1);
    expect(store.getState().activeMarkId).toBe('mark_2000_4000');

    store
      .getState()
      .addLoopMark({ id: 'duplicate', startMs: 2000, endMs: 4000, label: 'again' });
    expect(store.getState().progress.loopMarks).toHaveLength(1);
    expect(store.getState().progress.loopMarks[0]?.id).toBe('mark_2000_4000');
    expect(store.getState().progress.loopMarks[0]?.label).toBe('again');

    store.getState().selectLoopMark('mark_2000_4000');
    expect(store.getState().manualDraft).toEqual({ aMs: 2000, bMs: 4000 });

    store.getState().removeLoopMark('mark_2000_4000');
    expect(store.getState().progress.loopMarks).toHaveLength(0);
    expect(store.getState().activeMarkId).toBeNull();
  });

  it('rejects marks shorter than the minimum span', () => {
    const store = readyStore();
    store.getState().addLoopMark({ id: 'short', startMs: 2000, endMs: 2200 });

    expect(store.getState().progress.loopMarks).toHaveLength(0);
  });
});

describe('progress derivation', () => {
  it('counts riffs with at least one attempt, not good status', () => {
    const progress = progressWith({
      riffState: {
        seg_1000: {
          status: 'again',
          repeats: 3,
          attempts: 2,
          goodCount: 0,
          lastAt: 1,
        },
        seg_6000: {
          status: 'good',
          repeats: 3,
          attempts: 0,
          goodCount: 0,
          lastAt: 1,
        },
      },
    });

    expect(countPracticed(progress, SEGMENTS)).toBe(1);
  });

  it('reconciles activeSegmentId when progress is restored', () => {
    const store = readyStore();
    store.getState().setProgress(progressWith({ activeSegmentId: 'seg_6000' }));
    expect(store.getState().activeSegmentId).toBe('seg_6000');

    store.getState().setProgress(progressWith({ activeSegmentId: 'seg_nope' }));
    expect(store.getState().activeSegmentId).toBe('seg_1000');
  });

  it('records one attempt per saved take without touching the legacy status', () => {
    const store = readyStore();
    store.getState().recordTakeAttempt('seg_1000');
    expect(store.getState().progress.riffState.seg_1000).toMatchObject({
      status: 'new',
      attempts: 1,
      goodCount: 0,
    });

    store.getState().setProgress(
      progressWith({
        riffState: {
          seg_1000: {
            status: 'again',
            repeats: 1,
            attempts: 2,
            goodCount: 1,
            lastAt: 1,
          },
        },
      }),
    );
    store.getState().recordTakeAttempt('seg_1000');
    expect(store.getState().progress.riffState.seg_1000).toMatchObject({
      status: 'again',
      attempts: 3,
      goodCount: 1,
    });
  });
});

describe('manual point refresh', () => {
  it('accepts a fresh clock only for the same tab and video', () => {
    expect(
      freshPointMs(videoState({ currentTime: 12.345 }), {
        tabId: 7,
        videoId: VIDEO_ID,
      }),
    ).toBe(12_345);
    expect(
      freshPointMs(videoState({ tabId: 8 }), { tabId: 7, videoId: VIDEO_ID }),
    ).toBeNull();
    expect(
      freshPointMs(videoState({ videoId: NEXT_VIDEO_ID }), {
        tabId: 7,
        videoId: VIDEO_ID,
      }),
    ).toBeNull();
    expect(
      freshPointMs(videoState({ hasVideo: false, videoId: null }), {
        tabId: 7,
        videoId: VIDEO_ID,
      }),
    ).toBeNull();
  });
});

describe('playback setting rules', () => {
  it('clamps rate to 0.5..2.0 in steps of 0.05', () => {
    expect(clampRate(0.2)).toBe(0.5);
    expect(clampRate(1.234)).toBe(1.25);
    expect(clampRate(2.4)).toBe(2);
    expect(clampRate(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('keeps one pass and the legacy status while attempts grow', () => {
    const first = nextAttemptState(undefined, 1000);
    expect(first).toEqual({
      status: 'new',
      repeats: 1,
      attempts: 1,
      goodCount: 0,
      lastAt: 1000,
    });

    const legacy = {
      status: 'good' as const,
      repeats: 1,
      attempts: 4,
      goodCount: 3,
      lastAt: 1,
    };
    expect(nextAttemptState(legacy, 2000)).toEqual({
      status: 'good',
      repeats: 1,
      attempts: 5,
      goodCount: 3,
      lastAt: 2000,
    });
  });
});

describe('transport record guard', () => {
  const base = {
    controlsDisabled: false,
    hasRange: true,
    recorderActive: false,
    samplePlaying: false,
    micBlocked: false,
  };

  it('arms a take whenever a range exists and the recorder is free', () => {
    expect(canStartRecording(base)).toBe(true);
  });

  it('never starts a take while the sample or the recorder owns audio', () => {
    expect(canStartRecording({ ...base, samplePlaying: true })).toBe(false);
    expect(canStartRecording({ ...base, recorderActive: true })).toBe(false);
  });

  it('stays off without a range, enabled controls or an available mic', () => {
    expect(canStartRecording({ ...base, hasRange: false })).toBe(false);
    expect(canStartRecording({ ...base, controlsDisabled: true })).toBe(false);
    expect(canStartRecording({ ...base, micBlocked: true })).toBe(false);
  });
});

describe('transcript load deferral', () => {
  it('never starts a load while an ad is playing', () => {
    const base = {
      reset: true,
      hasVideo: true,
      videoId: VIDEO_ID,
      isLive: false,
      isAd: false,
    };

    expect(shouldLoadVideoNow(base)).toBe(true);
    expect(shouldLoadVideoNow({ ...base, isAd: true })).toBe(false);
    expect(shouldLoadVideoNow({ ...base, isLive: true })).toBe(false);
    expect(shouldLoadVideoNow({ ...base, hasVideo: false })).toBe(false);
    expect(shouldLoadVideoNow({ ...base, videoId: null })).toBe(false);
    expect(shouldLoadVideoNow({ ...base, reset: false })).toBe(false);
  });

  it('recovers only a still-deferred transcript load after the ad', () => {
    const afterAd = {
      wasAd: true,
      isAd: false,
      videoId: VIDEO_ID,
      isLive: false,
      status: 'loading' as const,
      transcriptLoading: true,
      segments: null,
    };

    expect(shouldLoadAfterAd(afterAd)).toBe(true);
    expect(
      shouldLoadAfterAd({ ...afterAd, transcriptLoading: false }),
    ).toBe(true);
    expect(shouldLoadAfterAd({ ...afterAd, wasAd: false })).toBe(false);
    expect(shouldLoadAfterAd({ ...afterAd, isAd: true })).toBe(false);
    expect(shouldLoadAfterAd({ ...afterAd, isLive: true })).toBe(false);
    expect(shouldLoadAfterAd({ ...afterAd, videoId: null })).toBe(false);
    expect(
      shouldLoadAfterAd({ ...afterAd, status: 'ready', segments: SEGMENTS }),
    ).toBe(false);
  });

  it('never reloads over the manual A/B fallback', () => {
    // A failed transcript leaves status `manual` with `segments:null`; the
    // ad clearing must not wipe the learner's A/B marks with a new load.
    const manual = {
      wasAd: true,
      isAd: false,
      videoId: VIDEO_ID,
      isLive: false,
      status: 'manual' as const,
      transcriptLoading: false,
      segments: null,
    };

    expect(shouldLoadAfterAd(manual)).toBe(false);
    expect(
      shouldLoadAfterAd({ ...manual, status: 'ready', segments: [] }),
    ).toBe(false);
  });
});

describe('cached transcript refresh', () => {
  it('plans cache-first load with a background refresh', () => {
    expect(planTranscriptLoad(CACHED_RECORD)).toEqual({
      mode: 'cache',
      record: CACHED_RECORD,
    });
    expect(planTranscriptLoad(null)).toEqual({ mode: 'fetch' });
  });

  it('applies a fresh transcript over the cached view', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    store.getState().setProgress(createDefaultProgress());
    store.getState().applyCachedTranscript(CACHED_RECORD);

    expect(store.getState().status).toBe('ready');
    expect(store.getState().segments).toEqual(SEGMENTS);

    const fresh = [{ id: 'seg_1000', startMs: 1000, endMs: 3000, text: 'fresh text' }];
    store.getState().applyTranscript(transcript({ segments: fresh }));

    expect(store.getState().segments).toEqual(fresh);
    expect(store.getState().status).toBe('ready');
  });
});

describe('loop events and copy', () => {
  it('applies loop phases and stops to idle', () => {
    const store = readyStore();
    store.getState().applyLoopEvent({
      type: 'LOOP_PHASE',
      phase: 'gap',
      repeatIndex: 2,
      repeats: 3,
    });
    expect(store.getState().loopPhase).toBe('gap');

    store.getState().applyLoopEvent({ type: 'LOOP_STOPPED', reason: 'hidden' });
    expect(store.getState().loopPhase).toBe('idle');
  });

  it('maps stop reasons and command errors to Vietnamese copy', () => {
    expect(loopStoppedMessage('user')).toBeNull();
    expect(loopStoppedMessage('hidden')).toContain('Tab bị ẩn');
    expect(loopStoppedMessage('ad')).toContain('quảng cáo');
    expect(loopStoppedMessage('autoplay-blocked')).toContain('tự phát');
    expect(commandErrorMessage('ad')).toContain('quảng cáo');
    expect(commandErrorMessage('invalid-riff')).toContain('không hợp lệ');
  });

  it('counts completed loops without resetting on a video change', () => {
    const store = readyStore();
    expect(store.getState().loopDoneCount).toBe(0);

    store.getState().applyLoopEvent({
      type: 'LOOP_PHASE',
      phase: 'done',
      repeatIndex: 3,
      repeats: 3,
    });
    store.getState().applyLoopEvent({
      type: 'LOOP_PHASE',
      phase: 'done',
      repeatIndex: 1,
      repeats: 1,
    });
    expect(store.getState().loopDoneCount).toBe(2);

    store.getState().applyVideoState(videoState({ videoId: NEXT_VIDEO_ID }));
    expect(store.getState().loopDoneCount).toBe(2);
  });
});

describe('riff navigation helpers', () => {
  it('picks the next segment id without wrapping past the end', () => {
    expect(nextSegmentId(SEGMENTS, 'seg_1000')).toBe('seg_6000');
    expect(nextSegmentId(SEGMENTS, 'seg_6000')).toBeNull();
    expect(nextSegmentId(SEGMENTS, null)).toBe('seg_1000');
    expect(nextSegmentId([], 'seg_1000')).toBeNull();
    expect(nextSegmentId(null, 'seg_1000')).toBeNull();
  });

  it('picks the previous segment id without wrapping before the start', () => {
    expect(previousSegmentId(SEGMENTS, 'seg_6000')).toBe('seg_1000');
    expect(previousSegmentId(SEGMENTS, 'seg_1000')).toBeNull();
    expect(previousSegmentId(SEGMENTS, null)).toBeNull();
    expect(previousSegmentId(SEGMENTS, 'missing')).toBeNull();
    expect(previousSegmentId([], 'seg_1000')).toBeNull();
    expect(previousSegmentId(null, 'seg_1000')).toBeNull();
  });
});

describe('riff store — a position saved before re-segmentation', () => {
  it('moves to the nearest sentence instead of the first', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState());
    const last = SEGMENTS[SEGMENTS.length - 1]!;
    store.getState().setProgress({
      ...createDefaultProgress(),
      activeSegmentId: `seg_${last.startMs - 1}`,
    });
    store.getState().applyTranscript(transcript());

    expect(store.getState().activeSegmentId).toBe(last.id);
  });
});

describe('the name the player gave', () => {
  it('is updated when the channel arrives after the title', () => {
    const store = createRiffStore();
    store.getState().applyVideoState(videoState({ title: 'A talk', channel: '' }));
    store
      .getState()
      .applyVideoState(videoState({ title: 'A talk', channel: 'A channel' }));

    expect(store.getState().playerName?.channel).toBe('A channel');
  });
});
