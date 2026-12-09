import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_NGOS,
  countDictationGameCheck,
  createDefaultDictationGameProfile,
  unlockAllDictationGameProfile,
} from '@/lib/dictation-game';

describe('unlockAllDictationGameProfile', () => {
  it('opens every chapter page, the final page and all 81 ngộ lines', () => {
    const profile = createDefaultDictationGameProfile(1);
    const next = unlockAllDictationGameProfile(profile, 99);

    expect(next.journey.tribulation).toBe(
      DICTATION_GAME_JOURNEY_TRIBULATIONS,
    );
    expect(next.journey.scriptures).toEqual([
      ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((page) => page.id),
      DICTATION_GAME_FINAL_SCRIPTURE.id,
    ]);
    expect(next.journey.ngos).toEqual(
      DICTATION_GAME_NGOS.map((ngo) => ngo.id),
    );
    expect(next.journey.ngos).toHaveLength(81);
    expect(next.updatedAt).toBe(99);
  });

  it('keeps level, XP, streak, runs and totals untouched', () => {
    const profile = {
      ...createDefaultDictationGameProfile(1),
      level: 17,
      xp: 42,
      streak: 6,
      bestStreak: 9,
      totalSentences: 120,
      totalPerfect: 33,
      journey: {
        ...createDefaultDictationGameProfile(1).journey,
        runs: 2,
      },
    };

    const next = unlockAllDictationGameProfile(profile, 99);

    expect(next.level).toBe(17);
    expect(next.xp).toBe(42);
    expect(next.streak).toBe(6);
    expect(next.bestStreak).toBe(9);
    expect(next.totalSentences).toBe(120);
    expect(next.totalPerfect).toBe(33);
    expect(next.journey.runs).toBe(2);
  });

  it('keeps the perfect check that triggered the hidden bypass', () => {
    const checked = countDictationGameCheck(
      createDefaultDictationGameProfile(1),
      new Set(),
      'video|segment',
      { correct: 4, near: 0, missing: 0, wrong: 0, total: 4, extras: [] },
      { now: 2 },
    );
    const next = unlockAllDictationGameProfile(checked.profile, 3);

    expect(next.journey.tribulation).toBe(
      DICTATION_GAME_JOURNEY_TRIBULATIONS,
    );
    expect(next.level).toBe(checked.profile.level);
    expect(next.xp).toBe(checked.profile.xp);
    expect(next.streak).toBe(checked.profile.streak);
    expect(next.totalSentences).toBe(1);
    expect(next.totalPerfect).toBe(1);
    expect(next.journey.ngos).toHaveLength(81);
  });

  it('is idempotent and never mutates the input profile', () => {
    const profile = createDefaultDictationGameProfile(1);
    const once = unlockAllDictationGameProfile(profile, 99);
    const twice = unlockAllDictationGameProfile(once, 100);

    expect(twice).toEqual({ ...once, updatedAt: 100 });
    expect(profile.journey.tribulation).toBe(0);
    expect(profile.journey.scriptures).toEqual([]);
    expect(profile.journey.ngos).toEqual([]);
  });
});
