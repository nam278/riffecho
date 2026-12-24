import { describe, expect, it } from 'vitest';

import {
  buildDrillCheckResult,
  drillCheckGate,
  type DrillCheckGateInput,
} from '@/features/drill/drill-check';

/**
 * Luyện **Kiểm tra** (v1.33, ticket #136): one take plus the settled Máy nghe
 * transcript feed the shared Nghe chép diff. The gate is pure so the disabled
 * states and their single hint are covered without a React DOM harness.
 */
const baseGate: DrillCheckGateInput = {
  hasTake: true,
  hasTarget: true,
  ready: true,
  supported: true,
  status: 'done',
  text: 'hello brave world',
};

describe('drill check gate', () => {
  it('is ready only after a take and a settled transcript with words', () => {
    const gate = drillCheckGate(baseGate);

    expect(gate).toEqual({ canCheck: true, reason: 'ready', hint: null });
  });

  it('never checks before a take exists', () => {
    const gate = drillCheckGate({ ...baseGate, hasTake: false });

    expect(gate.canCheck).toBe(false);
    expect(gate.reason).toBe('no-take');
    expect(gate.hint).toBeNull();
  });

  it('never checks without a subtitle target (manual A/B)', () => {
    const gate = drillCheckGate({ ...baseGate, hasTarget: false });

    expect(gate.canCheck).toBe(false);
    expect(gate.reason).toBe('no-target');
    expect(gate.hint).toContain('câu đích');
  });

  it('waits while the transcript is connecting or listening', () => {
    for (const status of ['connecting', 'listening'] as const) {
      const gate = drillCheckGate({ ...baseGate, status, text: 'hello' });

      expect(gate.canCheck).toBe(false);
      expect(gate.reason).toBe('pending');
      expect(gate.hint).toContain('Đang nghe');
    }
  });

  it('disables checking on an engine error with nothing heard', () => {
    const gate = drillCheckGate({
      ...baseGate,
      status: 'error',
      text: '',
    });

    expect(gate.canCheck).toBe(false);
    expect(gate.reason).toBe('error');
    expect(gate.hint).toContain('lỗi');
    expect(gate.hint).toContain('Thử lại');
  });

  it('checks words heard before an engine error, which the panel shows', () => {
    const gate = drillCheckGate({
      ...baseGate,
      status: 'error',
      error: 'Nhận dạng trên máy gặp lỗi mạng.',
      text: 'hello',
    });

    expect(gate).toEqual({ canCheck: true, reason: 'ready', hint: null });
  });

  it('hints at an error the panel no longer shows', () => {
    const gate = drillCheckGate({
      ...baseGate,
      status: 'done',
      error: 'Nhận dạng trên máy gặp lỗi mạng.',
      text: 'hello',
    });

    expect(gate.canCheck).toBe(true);
    expect(gate.hint).toBe('Nhận dạng trên máy gặp lỗi mạng.');
  });

  it('disables checking when the engine never heard a word', () => {
    for (const text of ['', '   ', '...!?—']) {
      const gate = drillCheckGate({ ...baseGate, text });

      expect(gate.canCheck).toBe(false);
      expect(gate.reason).toBe('empty');
      expect(gate.hint).toContain('Thử lại');
    }
  });

  it('points an unsupported engine at Settings → Nghe & Nói', () => {
    for (const input of [
      { ...baseGate, supported: false },
      { ...baseGate, ready: false },
    ]) {
      const gate = drillCheckGate(input);

      expect(gate.canCheck).toBe(false);
      expect(gate.reason).toBe('unavailable');
      expect(gate.hint).toContain('Cài đặt → Nghe & Nói');
    }
  });

  it('treats an idle engine with no text as empty, never as pending', () => {
    // A hidden panel clears the transcript and the engine returns to idle; the
    // take survives, so the gate must not hang on "Đang nghe…" forever.
    const idleEmpty = drillCheckGate({ ...baseGate, status: 'idle', text: '' });
    expect(idleEmpty.canCheck).toBe(false);
    expect(idleEmpty.reason).toBe('empty');

    // A populated transcript stays comparable even if the status is stale.
    expect(
      drillCheckGate({ ...baseGate, status: 'idle', text: 'hello' }).canCheck,
    ).toBe(true);
  });
});

describe('drill check result', () => {
  it('builds the shared word diff for a perfect transcript', () => {
    const result = buildDrillCheckResult({
      target: 'Hello, world!',
      transcript: 'hello world',
      ignoreEdgeExtras: true,
    });

    expect(result).not.toBeNull();
    expect(result!.correct).toBe(2);
    expect(result!.total).toBe(2);
    expect(result!.words.map((word) => word.kind)).toEqual([
      'correct',
      'correct',
    ]);
  });

  it('reports near, wrong and extra STT words like Nghe chép', () => {
    const result = buildDrillCheckResult({
      target: 'hello brave new world',
      transcript: 'hello big new word extra',
      ignoreEdgeExtras: false,
    })!;

    expect(result.words.map((word) => word.kind)).toEqual([
      'correct',
      'wrong',
      'correct',
      'near',
    ]);
    expect(result.near).toBe(1);
    expect(result.wrong).toBe(1);
    expect(result.missing).toBe(0);
    expect(result.extras).toEqual(['extra']);
    expect(result.ignoredExtras).toEqual([]);
  });

  it('marks a target word the engine did not hear as missing', () => {
    const result = buildDrillCheckResult({
      target: 'hello brave new world',
      transcript: 'hello new world',
      ignoreEdgeExtras: true,
    })!;

    expect(result.missing).toBe(1);
    expect(result.correct).toBe(3);
    expect(result.extras).toEqual([]);
  });

  it('applies the saved edge-extras preference to the drill diff', () => {
    const tolerant = buildDrillCheckResult({
      target: 'hello world',
      transcript: 'oh hello world extra',
      ignoreEdgeExtras: true,
    })!;
    const strict = buildDrillCheckResult({
      target: 'hello world',
      transcript: 'oh hello world extra',
      ignoreEdgeExtras: false,
    })!;

    expect(tolerant.extras).toEqual([]);
    expect(tolerant.ignoredExtras).toEqual(['oh', 'extra']);
    expect(strict.extras).toEqual(['oh', 'extra']);
    expect(strict.ignoredExtras).toEqual([]);
    expect(tolerant.correct).toBe(strict.correct);
  });

  it('returns null for an empty or punctuation-only transcript', () => {
    for (const transcript of ['', '   ', '...!?—']) {
      expect(
        buildDrillCheckResult({
          target: 'hello world',
          transcript,
          ignoreEdgeExtras: true,
        }),
      ).toBeNull();
    }
  });
});
