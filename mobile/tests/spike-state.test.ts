import { describe, expect, it } from 'vitest';
import { spikeReduce, type SpikeState } from '@/spike/spike-state';
import type { VideoRecord } from '@riff/lib/storage';

const video: VideoRecord = {
  videoId: 'abc',
  title: 'Video',
  channel: 'Channel',
  durationMs: 60_000,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  transcript: {
    segments: [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'hello' }],
    track: 'manual',
    format: 'srv3',
    lang: 'en',
    fetchedAt: 1,
    parserVersion: 2,
  },
};

describe('spikeReduce', () => {
  it('moves idle -> loading -> ready', () => {
    const loading = spikeReduce(
      { status: 'idle' },
      { type: 'load', videoId: 'abc' },
    );
    expect(loading).toEqual({ status: 'loading', videoId: 'abc' });

    const ready = spikeReduce(loading, {
      type: 'success',
      video,
      cached: false,
      elapsedMs: 42,
    });
    expect(ready).toEqual({
      status: 'ready',
      video,
      cached: false,
      elapsedMs: 42,
    });
  });

  it('moves loading -> error with a reason', () => {
    const error = spikeReduce(
      { status: 'loading', videoId: 'abc' },
      { type: 'failure', reason: 'no-captions' },
    );
    expect(error).toEqual({ status: 'error', reason: 'no-captions' });
  });

  it('resets to idle from every state', () => {
    const states: SpikeState[] = [
      { status: 'loading', videoId: 'abc' },
      { status: 'ready', video, cached: true, elapsedMs: 1 },
      { status: 'error', reason: 'blocked' },
    ];
    for (const state of states) {
      expect(spikeReduce(state, { type: 'reset' })).toEqual({ status: 'idle' });
    }
  });
});
