import { describe, expect, it } from 'vitest';

import {
  MANUAL_NUDGE_MS,
  MIN_MANUAL_SPAN_MS,
  defaultManualDraft,
  isManualRangeValid,
  manualSegmentForDraft,
  setDraftPoint,
} from '@/state/manual-ab';

describe('manual A/B range rules (extension manual-range port)', () => {
  it('pins the extension constants', () => {
    expect(MIN_MANUAL_SPAN_MS).toBe(500);
    expect(MANUAL_NUDGE_MS).toBe(100);
  });

  it('requires both points with a span of at least 500ms', () => {
    expect(isManualRangeValid({ aMs: 1000, bMs: 1499 })).toBe(false);
    expect(isManualRangeValid({ aMs: 1000, bMs: 1500 })).toBe(true);
    expect(isManualRangeValid({ aMs: null, bMs: 6000 })).toBe(false);
    expect(isManualRangeValid({ aMs: 1000, bMs: null })).toBe(false);
    expect(isManualRangeValid({ aMs: null, bMs: null })).toBe(false);
  });

  it('setting A past B pushes B to keep the minimum span', () => {
    expect(setDraftPoint({ aMs: 1000, bMs: 2000 }, 'a', 1800, 10000)).toEqual({
      aMs: 1800,
      bMs: 2300,
    });
  });

  it('setting B before A+500ms raises B to A+500ms', () => {
    expect(setDraftPoint({ aMs: 1000, bMs: 2000 }, 'b', 1200, 10000)).toEqual({
      aMs: 1000,
      bMs: 1500,
    });
    expect(setDraftPoint({ aMs: 1000, bMs: 2000 }, 'b', 900, 10000)).toEqual({
      aMs: 1000,
      bMs: 1500,
    });
  });

  it('clamps against the duration tail instead of breaking the span', () => {
    expect(setDraftPoint({ aMs: 1000, bMs: 2000 }, 'a', 1800, 2100)).toEqual({
      aMs: 1600,
      bMs: 2100,
    });
  });

  it('leaves the other point unset while one side is missing', () => {
    expect(setDraftPoint({ aMs: null, bMs: null }, 'a', 3000, 10000)).toEqual({
      aMs: 3000,
      bMs: null,
    });
  });

  it('clamps a point at the last valid start inside the video', () => {
    expect(setDraftPoint({ aMs: null, bMs: null }, 'a', 4900, 5000)).toEqual({
      aMs: 4500,
      bMs: null,
    });
  });

  it('seeds a five-second default draft at the current time', () => {
    expect(defaultManualDraft(10000, 60000)).toEqual({ aMs: 10000, bMs: 15000 });
  });

  it('pulls the seeded span back inside the tail of the video', () => {
    expect(defaultManualDraft(58000, 60000)).toEqual({ aMs: 58000, bMs: 60000 });
  });

  it('cannot seed a draft on a video shorter than the minimum span', () => {
    expect(defaultManualDraft(0, 300)).toEqual({ aMs: null, bMs: null });
  });

  it('builds the manual practice segment only for a valid draft', () => {
    expect(manualSegmentForDraft({ aMs: 1000, bMs: 6000 })).toEqual({
      id: 'manual_1000_6000',
      startMs: 1000,
      endMs: 6000,
      text: '',
    });
    expect(manualSegmentForDraft({ aMs: 1000, bMs: 1200 })).toBeNull();
    expect(manualSegmentForDraft({ aMs: null, bMs: null })).toBeNull();
  });
});
