import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_NGOS,
  countDictationGameCheck,
  createDefaultDictationGameProfile,
  jumpDictationGameProfileToNextBoss,
  unlockAllDictationGameProfile,
  type DictationGameProfile,
} from '@/lib/dictation-game';

function profileAt(tribulation: number): DictationGameProfile {
  const base = createDefaultDictationGameProfile(1);
  return {
    ...base,
    level: 7,
    xp: 31,
    streak: 4,
    bestStreak: 8,
    totalSentences: 40,
    totalPerfect: 12,
    journey: {
      ...base.journey,
      tribulation,
      runs: 2,
      scriptures: ['chapter-1'],
      ngos: ['ngo-1', 'ngo-2'],
    },
  };
}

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

  it('keeps a previously counted check intact', () => {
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

describe('jumpDictationGameProfileToNextBoss', () => {
  it('stops one check before the next chapter boss', () => {
    const cases: Array<[number, number]> = [
      [0, 8],
      [1, 8],
      [7, 8],
      [8, 8],
      [9, 17],
      [10, 17],
      [17, 17],
      [18, 26],
      [26, 26],
      [27, 35],
      [54, 62],
      [79, 80],
      [80, 80],
      [81, 81],
    ];

    for (const [from, to] of cases) {
      expect(
        jumpDictationGameProfileToNextBoss(profileAt(from)).journey
          .tribulation,
      ).toBe(to);
    }
  });

  it('clamps corrupt progress instead of guessing', () => {
    expect(
      jumpDictationGameProfileToNextBoss(profileAt(-5)).journey.tribulation,
    ).toBe(8);
    expect(
      jumpDictationGameProfileToNextBoss(profileAt(999)).journey.tribulation,
    ).toBe(81);
    expect(
      jumpDictationGameProfileToNextBoss(profileAt(Number.NaN)).journey
        .tribulation,
    ).toBe(8);
    expect(
      jumpDictationGameProfileToNextBoss(profileAt(12.7)).journey.tribulation,
    ).toBe(17);
  });

  it('keeps level, XP, streak, runs and collections untouched', () => {
    const profile = profileAt(12);
    const next = jumpDictationGameProfileToNextBoss(profile, 99);

    expect(next.level).toBe(profile.level);
    expect(next.xp).toBe(profile.xp);
    expect(next.streak).toBe(profile.streak);
    expect(next.bestStreak).toBe(profile.bestStreak);
    expect(next.totalSentences).toBe(profile.totalSentences);
    expect(next.totalPerfect).toBe(profile.totalPerfect);
    expect(next.journey.runs).toBe(profile.journey.runs);
    expect(next.journey.scriptures).toEqual(['chapter-1']);
    expect(next.journey.ngos).toEqual(['ngo-1', 'ngo-2']);
    expect(next.updatedAt).toBe(99);
  });

  it('is idempotent on a boss boundary and never mutates the input', () => {
    const profile = profileAt(8);
    const once = jumpDictationGameProfileToNextBoss(profile, 99);
    const twice = jumpDictationGameProfileToNextBoss(once, 100);

    expect(once).toBe(profile);
    expect(twice).toBe(once);
    expect(profile.journey.tribulation).toBe(8);

    const jumped = jumpDictationGameProfileToNextBoss(profileAt(12), 99);
    expect(jumpDictationGameProfileToNextBoss(jumped, 100)).toBe(jumped);
  });
});
