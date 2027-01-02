import { describe, expect, it } from 'vitest';

import {
  phraseChips,
  pronunciationTips,
  slowTailRange,
  SLOW_TAIL_RATE,
} from '@/lib/phrase-chips';

describe('phraseChips', () => {
  it('leaves riffs up to 10 s or under six words whole', () => {
    expect(
      phraseChips({ startMs: 0, endMs: 9_000, text: 'One two three four five six seven' }),
    ).toEqual([]);
    expect(
      phraseChips({ startMs: 0, endMs: 12_000, text: 'Short sentence here' }),
    ).toEqual([]);
  });

  it('splits a long riff into two chunks at word boundaries with times', () => {
    const chips = phraseChips({
      startMs: 1_000,
      endMs: 13_000,
      text: 'One two three four five six seven eight',
    });
    expect(chips).toHaveLength(2);
    expect(chips.map((chip) => chip.text)).toEqual([
      'One two three four',
      'five six seven eight',
    ]);
    expect(chips[0]).toMatchObject({ startMs: 1_000, endMs: 7_000 });
    expect(chips[1]).toMatchObject({ startMs: 7_000, endMs: 13_000 });
  });

  it('splits past 18 s into three chunks', () => {
    const chips = phraseChips({
      startMs: 0,
      endMs: 20_000,
      text: 'a b c d e f g h i',
    });
    expect(chips).toHaveLength(3);
    expect(chips.map((chip) => chip.text)).toEqual(['a b c', 'd e f', 'g h i']);
  });
});

describe('slowTailRange', () => {
  it('plays the last 0.6 s at 0.75x', () => {
    expect(slowTailRange({ startMs: 1_000, endMs: 4_000 })).toEqual({
      startMs: 3_400,
      endMs: 4_000,
      rate: SLOW_TAIL_RATE,
    });
  });

  it('skips a very short riff', () => {
    expect(slowTailRange({ startMs: 0, endMs: 1_000 })).toBeNull();
  });
});

describe('pronunciationTips', () => {
  it('names the -ed ending and gives a general stress tip', () => {
    const tips = pronunciationTips('We talked');
    expect(tips[0]).toContain('-ed');
    expect(tips.at(-1)).toContain('trọng âm');
    expect(tips.length).toBeLessThanOrEqual(2);
  });

  it('names th and linking for a longer sentence', () => {
    const tips = pronunciationTips('Turn it on for the team');
    expect(tips[0]).toContain('th');
    expect(tips[1]).toContain('Nối âm');
  });

  it('does not mistake need/feed/this for -ed or -s endings', () => {
    const text = pronunciationTips('We need this feed').join(' ');
    expect(text).not.toContain('Đuôi -ed');
    expect(text).not.toContain('Đuôi -s/-es');
  });
});
