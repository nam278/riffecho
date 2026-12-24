import { describe, expect, it } from 'vitest';

import {
  buildDrillCheckResult,
  drillCheckGate,
  type DrillCheckGateInput,
} from '@/state/drill-check';

const base: DrillCheckGateInput = {
  hasTake: true,
  hasTarget: true,
  ready: true,
  supported: true,
  status: 'done',
  text: 'hello world',
};

describe('drillCheckGate (mobile port of features/drill/drill-check)', () => {
  it('allows checking a settled non-empty transcript', () => {
    expect(drillCheckGate(base)).toEqual({
      canCheck: true,
      reason: 'ready',
      hint: null,
    });
  });

  it('blocks without a take, silently (no hint slot used)', () => {
    expect(drillCheckGate({ ...base, hasTake: false })).toEqual({
      canCheck: false,
      reason: 'no-take',
      hint: null,
    });
  });

  it('blocks pending, error and empty transcripts with hints', () => {
    expect(drillCheckGate({ ...base, status: 'listening' }).reason).toBe(
      'pending',
    );
    expect(drillCheckGate({ ...base, status: 'connecting' }).reason).toBe(
      'pending',
    );
    expect(drillCheckGate({ ...base, status: 'error' }).reason).toBe('error');
    expect(drillCheckGate({ ...base, text: '   ' }).reason).toBe('empty');
    expect(drillCheckGate({ ...base, text: '...' }).reason).toBe('empty');
  });

  it('shows an error raised after the text was heard as a hint only', () => {
    expect(drillCheckGate({ ...base, error: 'Máy nghe gặp lỗi.' })).toEqual({
      canCheck: true,
      reason: 'ready',
      hint: 'Máy nghe gặp lỗi.',
    });
  });

  it('blocks unavailable engines and missing targets', () => {
    expect(drillCheckGate({ ...base, supported: false }).reason).toBe(
      'unavailable',
    );
    expect(drillCheckGate({ ...base, ready: false }).reason).toBe(
      'unavailable',
    );
    expect(drillCheckGate({ ...base, hasTarget: false }).reason).toBe(
      'no-target',
    );
  });
});

describe('buildDrillCheckResult', () => {
  it('diffs via the shared dictation engine', () => {
    const result = buildDrillCheckResult({
      target: 'hello brave world',
      transcript: 'hello world',
      ignoreEdgeExtras: true,
    });
    expect(result).not.toBeNull();
    expect(result?.correct).toBe(2);
    expect(result?.missing).toBe(1);
  });

  it('returns null for empty/punctuation-only transcripts', () => {
    expect(
      buildDrillCheckResult({
        target: 'hello world',
        transcript: '...',
        ignoreEdgeExtras: true,
      }),
    ).toBeNull();
  });
});
