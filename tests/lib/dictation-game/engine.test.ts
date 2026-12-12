import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BOSS_XP,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PERFECT_XP,
  DICTATION_GAME_STREAK_ACCURACY,
  DICTATION_GAME_TURN_THRESHOLD,
  applyDictationGameCheck,
  applyDictationGameXp,
  canPrestigeDictationGameProfile,
  createDefaultDictationGameProfile,
  dictationGameAccuracy,
  dictationGameSentenceDelta,
  dictationGameTurnForAccuracy,
  dictationGameXpForNextLevel,
  isPerfectDictationResult,
  prestigeDictationGameProfile,
  resetDictationGameProfile,
  type DictationGameBattleAdapter,
  type DictationGameCheckedResult,
  type DictationGameJourney,
  type DictationGameProfile,
} from '@/lib/dictation-game';

import { TEST_DICTATION_GAME_VOLUMES } from '@/tests/fixtures/dictation-game-volumes';

const NOW = Date.UTC(2026, 11, 9);

function checkedResult(
  overrides: Partial<DictationGameCheckedResult> = {},
): DictationGameCheckedResult {
  return {
    correct: 1,
    near: 0,
    missing: 0,
    wrong: 0,
    total: 1,
    extras: [],
    ...overrides,
  };
}

function profile(
  overrides: Partial<DictationGameProfile> = {},
): DictationGameProfile {
  return { ...createDefaultDictationGameProfile(NOW), ...overrides };
}

function journeyAt(tribulation: number): DictationGameJourney {
  return { ...createDefaultDictationGameProfile(NOW).journey, tribulation };
}

function journeyWith(
  overrides: Partial<DictationGameJourney> = {},
): DictationGameJourney {
  return { ...createDefaultDictationGameProfile(NOW).journey, ...overrides };
}

describe('dictation game profile', () => {
  it('starts at level 1 with an empty journey and no orbs', () => {
    const start = createDefaultDictationGameProfile(NOW);

    expect(start).toEqual({
      version: 1,
      level: 1,
      xp: 0,
      streak: 0,
      bestStreak: 0,
      totalSentences: 0,
      totalPerfect: 0,
      journey: {
        tribulation: 0,
        runs: 0,
        scriptures: [],
        ngos: [],
      },
      updatedAt: NOW,
    });
    expect('orbs' in start).toBe(false);
    expect('summons' in start).toBe(false);
  });
});

describe('dictation game level curve', () => {
  it('needs 100 + (level - 1) * 50 XP to reach the next level', () => {
    expect(dictationGameXpForNextLevel(1)).toBe(100);
    expect(dictationGameXpForNextLevel(2)).toBe(150);
    expect(dictationGameXpForNextLevel(50)).toBe(2550);
    expect(dictationGameXpForNextLevel(DICTATION_GAME_MAX_LEVEL)).toBe(5000);
  });

  it('caps the level at 99', () => {
    expect(
      applyDictationGameXp(DICTATION_GAME_MAX_LEVEL, 0, 10_000),
    ).toEqual({
      level: DICTATION_GAME_MAX_LEVEL,
      xp: 0,
      levelsGained: 0,
      levelsLost: 0,
    });
  });

  it('gains several levels in one step', () => {
    expect(applyDictationGameXp(1, 0, 250)).toEqual({
      level: 3,
      xp: 0,
      levelsGained: 2,
      levelsLost: 0,
    });
    expect(applyDictationGameXp(2, 140, 20)).toEqual({
      level: 3,
      xp: 10,
      levelsGained: 1,
      levelsLost: 0,
    });
  });

  it('drops at most one level and clamps XP to zero', () => {
    expect(applyDictationGameXp(4, 20, -400)).toEqual({
      level: 3,
      xp: 0,
      levelsGained: 0,
      levelsLost: 1,
    });
    expect(applyDictationGameXp(4, 20, -10)).toEqual({
      level: 4,
      xp: 10,
      levelsGained: 0,
      levelsLost: 0,
    });
  });

  it('clamps at level 1', () => {
    expect(applyDictationGameXp(1, 10, -500)).toEqual({
      level: 1,
      xp: 0,
      levelsGained: 0,
      levelsLost: 0,
    });
  });

  it('keeps a level drop at max level but discards positive XP', () => {
    expect(applyDictationGameXp(DICTATION_GAME_MAX_LEVEL, 0, -10)).toEqual({
      level: DICTATION_GAME_MAX_LEVEL - 1,
      xp: 0,
      levelsGained: 0,
      levelsLost: 1,
    });
  });
});

describe('dictation game sentence rewards', () => {
  it('scores correct, near, missing, wrong and extra words', () => {
    expect(
      dictationGameSentenceDelta(checkedResult({ correct: 10, total: 10 })),
    ).toBe(100);
    expect(
      dictationGameSentenceDelta(
        checkedResult({ correct: 7, near: 2, wrong: 1, total: 10 }),
      ),
    ).toBe(68);
    expect(
      dictationGameSentenceDelta(
        checkedResult({
          correct: 7,
          missing: 2,
          wrong: 1,
          total: 10,
          extras: ['uh'],
        }),
      ),
    ).toBe(35);
  });

  it('detects a perfect sentence; extras and near misses break it', () => {
    expect(
      isPerfectDictationResult(checkedResult({ correct: 3, total: 3 })),
    ).toBe(true);
    expect(
      isPerfectDictationResult(
        checkedResult({ correct: 2, near: 1, total: 3 }),
      ),
    ).toBe(false);
    expect(
      isPerfectDictationResult(
        checkedResult({ correct: 3, total: 3, extras: ['uh'] }),
      ),
    ).toBe(false);
    expect(
      isPerfectDictationResult(
        checkedResult({ correct: 0, total: 0, near: 0, missing: 0, wrong: 0 }),
      ),
    ).toBe(false);
  });

  it('awards 50 XP on top of the sentence XP for a perfect check', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile(),
      checkedResult({ correct: 4, total: 4 }),
      { now: NOW + 1 },
    );

    expect(reward.baseXp).toBe(40);
    expect(reward.xpDelta).toBe(40 + DICTATION_GAME_PERFECT_XP);
    expect(reward.perfect).toBe(true);
    expect(next.xp).toBe(90);
    expect(next.totalPerfect).toBe(1);
    expect(next.totalSentences).toBe(1);
    expect(next.updatedAt).toBe(NOW + 1);
  });

  it('counts every counted check in totalSentences', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile({ totalSentences: 4, totalPerfect: 1 }),
      checkedResult({ correct: 1, wrong: 1, total: 2 }),
    );

    expect(reward.perfect).toBe(false);
    expect(next.totalSentences).toBe(5);
    expect(next.totalPerfect).toBe(1);
  });
});

describe('dictation game streak', () => {
  it('increments at exactly 0.8 accuracy and resets below', () => {
    const good = applyDictationGameCheck(
      profile({ streak: 2, bestStreak: 4 }),
      checkedResult({ correct: 4, wrong: 1, total: 5 }),
    );
    expect(good.reward.accuracy).toBe(DICTATION_GAME_STREAK_ACCURACY);
    expect(good.profile.streak).toBe(3);
    expect(good.profile.bestStreak).toBe(4);

    const best = applyDictationGameCheck(
      profile({ streak: 4, bestStreak: 4 }),
      checkedResult({ correct: 4, wrong: 1, total: 5 }),
    );
    expect(best.profile.streak).toBe(5);
    expect(best.profile.bestStreak).toBe(5);

    const bad = applyDictationGameCheck(
      profile({ streak: 6, bestStreak: 6 }),
      checkedResult({ correct: 3, wrong: 2, total: 5 }),
    );
    expect(bad.profile.streak).toBe(0);
    expect(bad.profile.bestStreak).toBe(6);
  });

  it('counts near misses as misses for accuracy', () => {
    expect(dictationGameAccuracy({ correct: 1, total: 2 })).toBe(0.5);
    expect(dictationGameAccuracy({ correct: 0, total: 0 })).toBe(0);
  });
});

describe('dictation game journey and battle', () => {
  it('advances one tribulation per check and starts with a minion', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile(),
      checkedResult({ correct: 5, total: 5 }),
    );

    expect(next.journey.tribulation).toBe(1);
    expect(reward.tribulation).toBe(1);
    expect(reward.chapter).toBe(1);
    expect(reward.battle?.foe.kind).toBe('minion');
  });

  it('uses the chapter boss on every ninth tribulation', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 5, total: 5 }),
    );

    expect(next.journey.tribulation).toBe(9);
    expect(reward.battle?.foe.kind).toBe('boss');
    if (reward.battle?.foe.kind === 'boss') {
      expect(reward.battle.foe.name).toBe('Hỗn Thế Ma Vương');
      expect(reward.battle.foe.chapter).toBe(1);
    }
  });

  it('computes boss HP from words and damage from correct/near words', () => {
    const { reward } = applyDictationGameCheck(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 7, near: 2, wrong: 1, total: 10 }),
    );

    expect(reward.battle?.damage).toBe(78);
    expect(reward.battle?.hp).toBe(80);
    expect(reward.battle?.defeated).toBe(false);
  });

  it('turns by accuracy: player above 50%, foe below, draw at 50%', () => {
    const turnAt = (correct: number) =>
      applyDictationGameCheck(
        profile({ journey: journeyAt(0) }),
        checkedResult({ correct, wrong: 4 - correct, total: 4 }),
      ).reward.battle?.turn;

    expect(turnAt(3)).toBe('player');
    expect(turnAt(2)).toBe('draw');
    expect(turnAt(1)).toBe('foe');
    expect(dictationGameTurnForAccuracy(0.5)).toBe('draw');
    expect(DICTATION_GAME_TURN_THRESHOLD).toBe(0.5);
  });

  it('adds 100 XP when the boss is defeated', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile({ level: 2, xp: 0, journey: journeyAt(8) }),
      checkedResult({ correct: 8, wrong: 2, total: 10 }),
    );

    expect(reward.battle?.defeated).toBe(true);
    expect(reward.bossDefeated).toBe(true);
    expect(reward.baseXp).toBe(60);
    expect(reward.xpDelta).toBe(60 + DICTATION_GAME_BOSS_XP);
    expect(next.level).toBe(3);
    expect(next.xp).toBe(10);
  });

  it('counterattacks while the boss lives: positive delta flips, negative doubles', () => {
    const positive = applyDictationGameCheck(
      profile({ xp: 80, journey: journeyAt(8) }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
    );
    expect(positive.reward.baseXp).toBe(20);
    expect(positive.reward.xpDelta).toBe(-20);
    expect(positive.profile.xp).toBe(60);
    expect(positive.reward.battle?.defeated).toBe(false);

    const negative = applyDictationGameCheck(
      profile({ level: 2, xp: 100, journey: journeyAt(8) }),
      checkedResult({ correct: 3, wrong: 7, total: 10 }),
    );
    expect(negative.reward.baseXp).toBe(-40);
    expect(negative.reward.xpDelta).toBe(-80);
    expect(negative.profile.xp).toBe(20);
  });

  it('a surviving minion does not counterattack', () => {
    const { reward } = applyDictationGameCheck(
      profile({ xp: 80, journey: journeyAt(0) }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
    );

    expect(reward.battle?.foe.kind).toBe('minion');
    expect(reward.xpDelta).toBe(20);
  });

  it('stops at tribulation 81 until prestige', () => {
    const { profile: next, reward } = applyDictationGameCheck(
      profile({ journey: journeyAt(81) }),
      checkedResult({ correct: 5, total: 5 }),
    );

    expect(next.journey.tribulation).toBe(81);
    expect(reward.tribulation).toBe(81);
    expect(reward.chapter).toBe(9);
    expect(reward.battle).toBeNull();
  });

  it('lets a custom battle adapter pick the foe and turn', () => {
    const calls: unknown[] = [];
    const adapter: DictationGameBattleAdapter = {
      id: 'ghost',
      resolveBattle: (input) => {
        calls.push(input);
        return {
          foe: {
            kind: 'minion',
            id: 'ghost-1',
            name: 'Bóng Ma',
            title: 'Đối thủ',
          },
          turn: 'draw',
        };
      },
    };

    const { reward } = applyDictationGameCheck(
      profile(),
      checkedResult({ correct: 2, wrong: 2, total: 4 }),
      { battleAdapter: adapter },
    );

    expect(calls).toEqual([
      { tribulation: 1, accuracy: 0.5, damage: 20, hp: 32 },
    ]);
    expect(reward.battle?.turn).toBe('draw');
    expect(reward.battle?.foe.name).toBe('Bóng Ma');
    expect(reward.battle?.damage).toBe(20);
    expect(reward.battle?.hp).toBe(32);
  });
});

describe('dictation game ngộ and scripture unlocks', () => {
  it('opens the matching ngộ line on every counted check', () => {
    const first = applyDictationGameCheck(
      profile(),
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(first.profile.journey.ngos).toEqual(['ngo-1']);
    expect(first.reward.ngoId).toBe('ngo-1');
    expect(first.reward.scriptureId).toBeNull();

    const second = applyDictationGameCheck(
      first.profile,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(second.profile.journey.ngos).toEqual(['ngo-1', 'ngo-2']);
    expect(second.reward.ngoId).toBe('ngo-2');
  });

  it('opens a chapter page only when the boss falls', () => {
    const win = applyDictationGameCheck(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 10, total: 10 }),
    );

    expect(win.reward.bossDefeated).toBe(true);
    expect(win.profile.journey.scriptures).toEqual(['chapter-1']);
    expect(win.reward.scriptureId).toBe('chapter-1');
    expect(win.profile.journey.ngos).toContain('ngo-9');
    expect(win.reward.ngoId).toBe('ngo-9');

    const loss = applyDictationGameCheck(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
    );

    expect(loss.reward.bossDefeated).toBe(false);
    expect(loss.profile.journey.scriptures).toEqual([]);
    expect(loss.reward.scriptureId).toBeNull();
    expect(loss.profile.journey.ngos).toContain('ngo-9');
  });

  it('always opens the final page on check 81, full or partial', () => {
    const win = applyDictationGameCheck(
      profile({ journey: journeyAt(80) }),
      checkedResult({ correct: 10, total: 10 }),
    );

    expect(win.reward.bossDefeated).toBe(true);
    expect(win.profile.journey.scriptures).toEqual([
      'chapter-9',
      'final',
    ]);
    expect(win.reward.scriptureId).toBe('final');
    expect(win.reward.ngoId).toBe('ngo-81');
    expect(win.profile.journey.ngos).toEqual(['ngo-81']);

    const loss = applyDictationGameCheck(
      profile({ journey: journeyAt(80) }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
    );

    expect(loss.reward.bossDefeated).toBe(false);
    expect(loss.profile.journey.scriptures).toEqual(['final']);
    expect(loss.reward.scriptureId).toBe('final');
    expect(loss.profile.journey.ngos).toContain('ngo-81');
  });

  it('does not reopen pages or lines across prestige and replay', () => {
    const replay = applyDictationGameCheck(
      profile({
        journey: journeyWith({
          tribulation: 8,
          runs: 1,
          scriptures: ['chapter-1'],
          ngos: ['ngo-1', 'ngo-8'],
        }),
      }),
      checkedResult({ correct: 10, total: 10 }),
    );

    expect(replay.reward.bossDefeated).toBe(true);
    expect(replay.reward.scriptureId).toBeNull();
    expect(replay.profile.journey.scriptures).toEqual(['chapter-1']);
    expect(replay.reward.ngoId).toBe('ngo-9');
    expect(replay.profile.journey.ngos).toEqual([
      'ngo-1',
      'ngo-8',
      'ngo-9',
    ]);
  });

  it('keeps the first unlock order for pages and lines', () => {
    let current = profile();
    for (let index = 0; index < 18; index += 1) {
      current = applyDictationGameCheck(
        current,
        checkedResult({ correct: 1, total: 1 }),
      ).profile;
    }

    expect(current.journey.ngos).toEqual(
      Array.from({ length: 18 }, (_, index) => `ngo-${index + 1}`),
    );
    expect(current.journey.scriptures).toEqual(['chapter-1', 'chapter-2']);
  });

  it('keeps collections through prestige and reopens nothing already stored', () => {
    const completed = applyDictationGameCheck(
      profile({ journey: journeyAt(80) }),
      checkedResult({ correct: 10, total: 10 }),
    );
    expect(completed.profile.journey.scriptures).toEqual([
      'chapter-9',
      'final',
    ]);
    expect(completed.profile.journey.ngos).toEqual(['ngo-81']);

    const prestiged = prestigeDictationGameProfile(completed.profile);
    expect(prestiged.journey.tribulation).toBe(0);
    expect(prestiged.journey.scriptures).toEqual(['chapter-9', 'final']);
    expect(prestiged.journey.ngos).toEqual(['ngo-81']);

    const replay = applyDictationGameCheck(
      {
        ...prestiged,
        journey: { ...prestiged.journey, tribulation: 80 },
      },
      checkedResult({ correct: 10, total: 10 }),
    );

    expect(replay.reward.bossDefeated).toBe(true);
    expect(replay.reward.scriptureId).toBeNull();
    expect(replay.reward.ngoId).toBeNull();
    expect(replay.profile.journey.scriptures).toEqual([
      'chapter-9',
      'final',
    ]);
    expect(replay.profile.journey.ngos).toEqual(['ngo-81']);
  });

  it('keeps the final page when a completed journey is checked again', () => {
    const completed = applyDictationGameCheck(
      profile({
        journey: journeyWith({
          tribulation: 81,
          runs: 1,
          scriptures: ['final'],
          ngos: ['ngo-81'],
        }),
      }),
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(completed.reward.battle).toBeNull();
    expect(completed.reward.scriptureId).toBeNull();
    expect(completed.reward.ngoId).toBeNull();
    expect(completed.profile.journey.scriptures).toEqual(['final']);
    expect(completed.profile.journey.ngos).toEqual(['ngo-81']);
  });
});

describe('dictation game prestige and reset', () => {
  it('offers prestige only at the end of the journey', () => {
    expect(canPrestigeDictationGameProfile(profile())).toBe(false);
    expect(
      canPrestigeDictationGameProfile(profile({ journey: journeyAt(80) })),
    ).toBe(false);
    expect(
      canPrestigeDictationGameProfile(profile({ journey: journeyAt(81) })),
    ).toBe(true);
  });

  it('starts a new journey while keeping level, XP, streak and collections', () => {
    const before = profile({
      level: 12,
      xp: 120,
      streak: 3,
      bestStreak: 8,
      totalSentences: 81,
      totalPerfect: 20,
      journey: {
        tribulation: 81,
        runs: 2,
        scriptures: ['chapter-1', 'chapter-2', 'final'],
        ngos: ['ngo-1', 'ngo-81'],
      },
    });

    const next = prestigeDictationGameProfile(before, NOW + 5);

    expect(next.journey).toEqual({
      tribulation: 0,
      runs: 3,
      scriptures: ['chapter-1', 'chapter-2', 'final'],
      ngos: ['ngo-1', 'ngo-81'],
    });
    expect(next.level).toBe(12);
    expect(next.xp).toBe(120);
    expect(next.streak).toBe(3);
    expect(next.bestStreak).toBe(8);
    expect(next.totalSentences).toBe(81);
    expect(next.totalPerfect).toBe(20);
    expect(next.updatedAt).toBe(NOW + 5);
  });

  it('wipes the whole profile on reset', () => {
    const next = resetDictationGameProfile(NOW + 9);

    expect(next).toEqual(createDefaultDictationGameProfile(NOW + 9));
    expect(next.journey.scriptures).toEqual([]);
    expect(next.journey.ngos).toEqual([]);
  });

  it('stamps the default clock when no time is injected', () => {
    const before = Date.now();
    const next = resetDictationGameProfile();

    expect(next.updatedAt).toBeGreaterThanOrEqual(before);
  });
});

describe('dictation game check on a later volume', () => {
  const secondRun = (tribulation: number) =>
    profile({ journey: journeyWith({ tribulation, runs: 1 }) });
  const options = { now: NOW, volumes: TEST_DICTATION_GAME_VOLUMES };

  it("fights that volume's boss and opens its ngộ and chapter page", () => {
    const win = applyDictationGameCheck(
      secondRun(8),
      checkedResult({ correct: 10, total: 10 }),
      options,
    );

    expect(win.reward.battle?.foe).toMatchObject({
      kind: 'boss',
      id: 'q2-boss-hon-the-ma-vuong',
    });
    expect(win.reward.bossDefeated).toBe(true);
    expect(win.reward.ngoId).toBe('q2-ngo-9');
    expect(win.reward.scriptureId).toBe('q2-chapter-1');
    expect(win.profile.journey.ngos).toEqual(['q2-ngo-9']);
    expect(win.profile.journey.scriptures).toEqual(['q2-chapter-1']);
  });

  it("opens that volume's final page on check 81", () => {
    const last = applyDictationGameCheck(
      secondRun(80),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
      options,
    );

    expect(last.reward.scriptureId).toBe('q2-final');
    expect(last.profile.journey.scriptures).toEqual(['q2-final']);
  });
});
