import { describe, expect, it } from 'vitest';
import { percentile, summarizeBench } from '@/spike/caption-bench';

describe('percentile', () => {
  it('uses nearest-rank percentiles', () => {
    expect(percentile([], 50)).toBe(0);
    expect(percentile([10, 20, 30, 40], 50)).toBe(20);
    expect(percentile([10, 20, 30, 40], 95)).toBe(40);
  });
});

describe('summarizeBench', () => {
  it('counts parsed, succeeded, failed and latencies', () => {
    const summary = summarizeBench([
      { url: 'a', videoId: 'a', ok: true, elapsedMs: 10, segmentCount: 5 },
      { url: 'b', videoId: 'b', ok: true, elapsedMs: 20, segmentCount: 7 },
      { url: 'c', videoId: 'c', ok: false, reason: 'no-captions', elapsedMs: 30 },
      { url: 'd', videoId: null, ok: false, reason: 'bad-url', elapsedMs: 0 },
    ]);

    expect(summary).toEqual({
      total: 4,
      parsed: 3,
      succeeded: 2,
      failed: 1,
      successRate: 2 / 3,
      p50Ms: 20,
      p95Ms: 30,
    });
  });
});
