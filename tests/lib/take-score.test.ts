import { describe, expect, it } from 'vitest';

import {
  pinTakeScoreTargets,
  scoreTakeTranscript,
  takeScorePercent,
} from '@/lib/take-score';

describe('pinTakeScoreTargets', () => {
  it('pins new takes to the trimmed current sentence', () => {
    const pins = pinTakeScoreTargets({}, [{ id: 1 }], '  Hello there.  ');

    expect(pins).toEqual({ 1: 'Hello there.' });
  });

  it('never overwrites an existing take when the current sentence changes', () => {
    const first = pinTakeScoreTargets({}, [{ id: 1 }], 'First sentence.');
    const second = pinTakeScoreTargets(first, [{ id: 1 }], 'Second sentence.');

    expect(second).toBe(first);
    expect(second[1]).toBe('First sentence.');
  });

  it('pins a new take without changing earlier pins', () => {
    const first = pinTakeScoreTargets({}, [{ id: 1 }], 'First sentence.');
    const second = pinTakeScoreTargets(
      first,
      [{ id: 1 }, { id: 2 }],
      'Second sentence.',
    );

    expect(second).toEqual({
      1: 'First sentence.',
      2: 'Second sentence.',
    });
  });

  it('prunes removed takes', () => {
    const pins = pinTakeScoreTargets(
      {},
      [{ id: 1 }, { id: 2 }],
      'Same sentence.',
    );

    expect(pinTakeScoreTargets(pins, [{ id: 2 }], 'Same sentence.')).toEqual({
      2: 'Same sentence.',
    });
  });

  it('ignores empty targets and leaves the take unpinned', () => {
    const empty = pinTakeScoreTargets({}, [{ id: 1 }], '   ');
    expect(empty).toEqual({});
    expect(pinTakeScoreTargets(empty, [{ id: 1 }], null)).toBe(empty);
  });
});

describe('scoreTakeTranscript', () => {
  it('counts exact words and the rounded percentage', () => {
    const score = scoreTakeTranscript({
      sentence: 'one two three',
      transcript: 'one two',
    });

    expect(score).not.toBeNull();
    expect(score?.result.correct).toBe(2);
    expect(score?.result.total).toBe(3);
    expect(score?.result.missing).toBe(1);
    expect(score?.percent).toBe(67);
  });

  it('marks a one-character edit as a near-miss, not a correct word', () => {
    const score = scoreTakeTranscript({
      sentence: 'coffee',
      transcript: 'cofee',
    });

    expect(score?.result.words.map((word) => word.kind)).toEqual(['near']);
    expect(score?.result.near).toBe(1);
    expect(score?.result.correct).toBe(0);
    expect(score?.percent).toBe(0);
  });

  it('counts a paired substitution as wrong', () => {
    const score = scoreTakeTranscript({
      sentence: 'coffee',
      transcript: 'tea',
    });

    expect(score?.result.words.map((word) => word.kind)).toEqual(['wrong']);
    expect(score?.result.wrong).toBe(1);
    expect(score?.result.extras).toEqual([]);
  });

  it('tolerates leading and trailing extras only when the toggle is on', () => {
    const input = {
      sentence: 'one two three',
      transcript: 'well one two three friend',
    };

    const tolerant = scoreTakeTranscript({ ...input, ignoreEdgeExtras: true });
    expect(tolerant?.result.correct).toBe(3);
    expect(tolerant?.result.extras).toEqual([]);
    expect(tolerant?.result.ignoredExtras).toEqual(['well', 'friend']);

    const strict = scoreTakeTranscript({ ...input, ignoreEdgeExtras: false });
    expect(strict?.result.correct).toBe(3);
    expect(strict?.result.extras).toEqual(['well', 'friend']);
    expect(strict?.result.ignoredExtras).toEqual([]);
  });

  it('keeps middle extras strict even when edge tolerance is on', () => {
    const score = scoreTakeTranscript({
      sentence: 'one two three',
      transcript: 'one extra two three',
      ignoreEdgeExtras: true,
    });

    expect(score?.result.correct).toBe(3);
    expect(score?.result.extras).toEqual(['extra']);
  });

  it('returns null for an empty transcript, punctuation-only input or empty sentence', () => {
    expect(
      scoreTakeTranscript({ sentence: 'hello', transcript: '   ' }),
    ).toBeNull();
    expect(
      scoreTakeTranscript({ sentence: 'hello', transcript: '...' }),
    ).toBeNull();
    expect(
      scoreTakeTranscript({ sentence: '   ', transcript: 'hello' }),
    ).toBeNull();
  });
});

describe('takeScorePercent', () => {
  it('rounds correct/total and protects an empty total', () => {
    expect(takeScorePercent({ correct: 2, total: 3 })).toBe(67);
    expect(takeScorePercent({ correct: 3, total: 3 })).toBe(100);
    expect(takeScorePercent({ correct: 0, total: 0 })).toBe(0);
  });
});
