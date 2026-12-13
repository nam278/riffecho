import { describe, expect, it } from 'vitest';

import {
  drillEntryStopAction,
  hideStopAction,
  playbackDecision,
  sampleStartAction,
  transitionPlayback,
} from '@/features/drill/drill-playback-policy';

describe('drill playback arbitration', () => {
  it('starts an idle take and ignores a second request', () => {
    expect(playbackDecision('idle')).toBe('start');
    expect(playbackDecision('take')).toBe('ignore');
  });
});

describe('riff transition playback', () => {
  it('auto-plays only an explicit sentence click', () => {
    expect(transitionPlayback('select')).toBe('play');
    expect(transitionPlayback('next')).toBe('focus');
  });
});

describe('sample start', () => {
  it('selects the active range before playing from idle/next', () => {
    expect(sampleStartAction('idle')).toBe('select');
    expect(sampleStartAction('next')).toBe('select');
    expect(sampleStartAction('listening')).toBe('play');
    expect(sampleStartAction('recording')).toBe('play');
    expect(sampleStartAction('reviewing')).toBe('play');
    expect(sampleStartAction('error')).toBe('play');
  });
});

describe('panel hide', () => {
  it('stops a running take or sample loop in a drill mode', () => {
    for (const loopPhase of ['idle', 'playing', 'gap', 'done'] as const) {
      expect(
        hideStopAction({ drill: true, takeRunning: true, loopPhase }),
      ).toBe('stop');
    }
    expect(
      hideStopAction({ drill: true, takeRunning: false, loopPhase: 'playing' }),
    ).toBe('stop');
    expect(
      hideStopAction({ drill: true, takeRunning: false, loopPhase: 'gap' }),
    ).toBe('stop');
  });

  it('leaves silence and Xem playback alone', () => {
    expect(
      hideStopAction({ drill: true, takeRunning: false, loopPhase: 'idle' }),
    ).toBe('ignore');
    expect(
      hideStopAction({ drill: true, takeRunning: false, loopPhase: 'done' }),
    ).toBe('ignore');
    expect(
      hideStopAction({ drill: false, takeRunning: false, loopPhase: 'playing' }),
    ).toBe('ignore');
    expect(
      hideStopAction({ drill: false, takeRunning: true, loopPhase: 'idle' }),
    ).toBe('ignore');
  });
});

describe('drill entry stop (first-entry continuous playback)', () => {
  const base = {
    drill: true,
    videoId: 'vid1',
    tabId: 7,
    stoppedForKey: null,
  };

  it('stops once per tab+video once the tab is resolved', () => {
    expect(drillEntryStopAction(base)).toBe('stop');
    expect(
      drillEntryStopAction({ ...base, stoppedForKey: '7:vid1' }),
    ).toBe('ignore');
    // A new video in the same Luyện activation stops again.
    expect(
      drillEntryStopAction({
        ...base,
        videoId: 'vid2',
        stoppedForKey: '7:vid1',
      }),
    ).toBe('stop');
    // The same video on a different tab stops again too.
    expect(
      drillEntryStopAction({ ...base, tabId: 8, stoppedForKey: '7:vid1' }),
    ).toBe('stop');
  });

  it('waits for a resolved tab and never fires outside drill mode', () => {
    expect(drillEntryStopAction({ ...base, tabId: null })).toBe('ignore');
    expect(drillEntryStopAction({ ...base, videoId: null })).toBe('ignore');
    expect(drillEntryStopAction({ ...base, drill: false })).toBe('ignore');
  });
});
