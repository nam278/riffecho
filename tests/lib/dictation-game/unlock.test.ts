import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_CHAPTER_SCRIPTURES,
  DICTATION_GAME_FINAL_SCRIPTURE,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_NGOS,
  DICTATION_GAME_VOLUMES,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  advanceDictationGameProfileToRun,
  applyDictationGameCommand,
  countDictationGameCheck,
  createDefaultDictationGameProfile,
  dictationGameFinalStatus,
  dictationGameVolumeForProfile,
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

/** `profileAt` on the first run (Quyển 1). */
function firstRunAt(tribulation: number): DictationGameProfile {
  const profile = profileAt(tribulation);
  return { ...profile, journey: { ...profile.journey, runs: 0 } };
}

describe('unlockAllDictationGameProfile', () => {
  it('opens every page and ngộ line of every shipped volume', () => {
    const profile = createDefaultDictationGameProfile(1);
    const next = unlockAllDictationGameProfile(profile, 99);

    expect(next.journey.tribulation).toBe(DICTATION_GAME_JOURNEY_TRIBULATIONS);
    expect(next.journey.scriptures).toEqual([
      ...DICTATION_GAME_CHAPTER_SCRIPTURES.map((page) => page.id),
      DICTATION_GAME_FINAL_SCRIPTURE.id,
      ...Array.from({ length: 9 }, (_, index) => `q2-chapter-${index + 1}`),
      'q2-final',
      ...Array.from({ length: 9 }, (_, index) => `q3-chapter-${index + 1}`),
      'q3-final',
    ]);
    expect(next.journey.ngos).toEqual([
      ...DICTATION_GAME_NGOS.map((ngo) => ngo.id),
      ...Array.from({ length: 81 }, (_, index) => `q2-ngo-${index + 1}`),
      ...Array.from({ length: 81 }, (_, index) => `q3-ngo-${index + 1}`),
    ]);
    expect(next.updatedAt).toBe(99);
  });

  it('completes the summary page of every shipped volume', () => {
    const next = unlockAllDictationGameProfile(
      createDefaultDictationGameProfile(1),
      99,
    );

    for (const volume of DICTATION_GAME_VOLUMES) {
      expect(
        dictationGameFinalStatus(next.journey.scriptures, volume).complete,
      ).toBe(true);
    }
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

    expect(next.journey.tribulation).toBe(DICTATION_GAME_JOURNEY_TRIBULATIONS);
    expect(next.level).toBe(checked.profile.level);
    expect(next.xp).toBe(checked.profile.xp);
    expect(next.streak).toBe(checked.profile.streak);
    expect(next.totalSentences).toBe(1);
    expect(next.totalPerfect).toBe(1);
    expect(next.journey.ngos).toHaveLength(243);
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
        jumpDictationGameProfileToNextBoss(profileAt(from)).journey.tribulation,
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

/** `RIFFECHO_QUYEN` without the command queue: the run after the current one. */
function toNextVolume(profile: DictationGameProfile, now: number) {
  return advanceDictationGameProfileToRun(
    profile,
    profile.journey.runs + 1,
    now,
  );
}

describe('advancing to the next volume (RIFFECHO_QUYEN)', () => {
  it('starts the next volume at tribulation 0 without reaching 81', () => {
    for (const tribulation of [0, 12, 80, 81]) {
      const next = toNextVolume(
        firstRunAt(tribulation),
        99,
      );

      expect(next.journey.tribulation).toBe(0);
      expect(next.journey.runs).toBe(1);
      expect(dictationGameVolumeForProfile(next)).toBe(DICTATION_GAME_VOLUME_2);
      expect(next.updatedAt).toBe(99);
    }
  });

  it('keeps level, XP, streak, totals and every opened id', () => {
    const profile = profileAt(12);
    const next = toNextVolume(profile, 99);

    expect(next.level).toBe(profile.level);
    expect(next.xp).toBe(profile.xp);
    expect(next.streak).toBe(profile.streak);
    expect(next.bestStreak).toBe(profile.bestStreak);
    expect(next.totalSentences).toBe(profile.totalSentences);
    expect(next.totalPerfect).toBe(profile.totalPerfect);
    expect(next.journey.scriptures).toEqual(['chapter-1']);
    expect(next.journey.ngos).toEqual(['ngo-1', 'ngo-2']);
  });

  it('moves Quyển 2 on to Quyển 3', () => {
    const onQuyen2 = {
      ...profileAt(30),
      journey: { ...profileAt(30).journey, runs: 1 },
    };
    expect(dictationGameVolumeForProfile(onQuyen2)).toBe(DICTATION_GAME_VOLUME_2);

    const next = toNextVolume(onQuyen2, 99);

    expect(next.journey.runs).toBe(2);
    expect(next.journey.tribulation).toBe(0);
    expect(dictationGameVolumeForProfile(next)).toBe(DICTATION_GAME_VOLUME_3);
  });

  it('still adds a run on the last volume, so the next run replays it', () => {
    const onQuyen3 = profileAt(30); // runs: 2
    const next = toNextVolume(onQuyen3, 99);

    expect(next.journey.runs).toBe(3);
    expect(next.journey.tribulation).toBe(0);
    expect(dictationGameVolumeForProfile(next)).toBe(DICTATION_GAME_VOLUME_3);
  });

  it('lets the next counted check open the new volume from its start', () => {
    const next = toNextVolume(firstRunAt(12), 99);
    const checked = countDictationGameCheck(
      next,
      new Set(),
      'video|segment',
      { correct: 4, near: 0, missing: 0, wrong: 0, total: 4, extras: [] },
      { now: 100 },
    );

    expect(checked.reward?.tribulation).toBe(1);
    expect(checked.reward?.ngoId).toBe('q2-ngo-1');
    expect(checked.profile.journey.ngos).toEqual([
      'ngo-1',
      'ngo-2',
      'q2-ngo-1',
    ]);
  });

  it('never mutates the input profile', () => {
    const profile = profileAt(12);
    toNextVolume(profile, 99);

    expect(profile.journey.tribulation).toBe(12);
    expect(profile.journey.runs).toBe(2);
  });
});

describe('advanceDictationGameProfileToRun', () => {
  it('moves a profile behind the target run to its start', () => {
    const next = advanceDictationGameProfileToRun(profileAt(40), 3, 99);

    expect(next.journey.runs).toBe(3);
    expect(next.journey.tribulation).toBe(0);
    expect(next.updatedAt).toBe(99);
  });

  it('leaves a profile already at or past the target untouched', () => {
    const profile = profileAt(5); // runs: 2

    expect(advanceDictationGameProfileToRun(profile, 2, 99)).toBe(profile);
    expect(advanceDictationGameProfileToRun(profile, 1, 99)).toBe(profile);
  });
});

describe('applyDictationGameCommand', () => {
  it('runs RIFFECHO_PERFECT and RIFFECHO_BOSS through their patches', () => {
    const profile = profileAt(12);

    expect(
      applyDictationGameCommand(profile, { action: 'unlock' }, 99).profile,
    ).toEqual(unlockAllDictationGameProfile(profile, 99));
    expect(
      applyDictationGameCommand(profile, { action: 'boss' }, 99).profile,
    ).toEqual(jumpDictationGameProfileToNextBoss(profile, 99));
  });

  it('pins the RIFFECHO_QUYEN target on first use so a replay never skips twice', () => {
    const stale = profileAt(12); // runs: 2
    const first = applyDictationGameCommand(
      stale,
      { action: 'volume', targetRuns: null },
      99,
    );

    expect(first.command).toEqual({ action: 'volume', targetRuns: 3 });
    expect(first.profile.journey).toMatchObject({ runs: 3, tribulation: 0 });

    // Re-applied over the already advanced profile: unchanged.
    const again = applyDictationGameCommand(first.profile, first.command, 100);
    expect(again.profile).toBe(first.profile);

    // Re-applied over a late read of the pre-command profile: same journey.
    const late = applyDictationGameCommand(stale, first.command, 100);
    expect(late.profile.journey).toEqual(first.profile.journey);

    // Re-applied after a check in the new run: progress is kept.
    const played = {
      ...first.profile,
      journey: { ...first.profile.journey, tribulation: 1 },
    };
    expect(applyDictationGameCommand(played, first.command, 100).profile).toBe(
      played,
    );
  });

  it('resolves two RIFFECHO_QUYEN commands to two different runs', () => {
    const start = profileAt(12); // runs: 2
    const first = applyDictationGameCommand(
      start,
      { action: 'volume', targetRuns: null },
      99,
    );
    const second = applyDictationGameCommand(
      first.profile,
      { action: 'volume', targetRuns: null },
      100,
    );

    expect(second.profile.journey.runs).toBe(4);
    expect(second.command).toEqual({ action: 'volume', targetRuns: 4 });
  });
});
