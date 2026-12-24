import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BOSS_XP,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PERFECT_XP,
  DICTATION_GAME_STREAK_ACCURACY,
  DICTATION_GAME_TURN_THRESHOLD,
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  applyDictationGameCheck,
  applyDictationGameXp,
  canPrestigeDictationGameProfile,
  createDefaultDictationGameProfile,
  dictationGameAccuracy,
  dictationGameFinalStatus,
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

  it('counts near misses as right words for accuracy', () => {
    expect(dictationGameAccuracy({ correct: 1, near: 0, total: 2 })).toBe(0.5);
    expect(dictationGameAccuracy({ correct: 1, near: 1, total: 2 })).toBe(1);
    expect(dictationGameAccuracy({ correct: 0, near: 0, total: 0 })).toBe(0);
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

  it('does not reopen pages or lines already stored', () => {
    const replay = applyDictationGameCheck(
      profile({
        journey: journeyWith({
          tribulation: 8,
          runs: 0,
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

  it('keeps Quyển 1 collections through Thỉnh Kinh and opens Quyển 2 ids next', () => {
    const completed = applyDictationGameCheck(
      profile({ level: 9, xp: 30, journey: journeyAt(80) }),
      checkedResult({ correct: 10, total: 10 }),
    );
    expect(completed.profile.journey.scriptures).toEqual([
      'chapter-9',
      'final',
    ]);
    expect(completed.profile.journey.ngos).toEqual(['ngo-81']);

    const prestiged = prestigeDictationGameProfile(completed.profile);
    expect(prestiged.journey.tribulation).toBe(0);
    expect(prestiged.journey.runs).toBe(1);
    expect(prestiged.journey.scriptures).toEqual(['chapter-9', 'final']);
    expect(prestiged.journey.ngos).toEqual(['ngo-81']);
    expect(prestiged.level).toBe(completed.profile.level);
    expect(prestiged.xp).toBe(completed.profile.xp);
    expect(prestiged.streak).toBe(completed.profile.streak);

    const next = applyDictationGameCheck(
      prestiged,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(next.reward.ngoId).toBe('q2-ngo-1');
    expect(next.profile.journey.ngos).toEqual(['ngo-81', 'q2-ngo-1']);
    expect(next.profile.journey.scriptures).toEqual(['chapter-9', 'final']);
  });

  it('opens Quyển 3 ids after the second Thỉnh Kinh, keeping Quyển 2 collections', () => {
    const completed = applyDictationGameCheck(
      profile({
        journey: journeyWith({
          tribulation: 80,
          runs: 1,
          scriptures: ['q2-chapter-9'],
          ngos: ['q2-ngo-80'],
        }),
      }),
      checkedResult({ correct: 10, total: 10 }),
    );
    expect(completed.reward.scriptureId).toBe('q2-final');

    const prestiged = prestigeDictationGameProfile(completed.profile);
    expect(prestiged.journey.runs).toBe(2);
    expect(prestiged.journey.scriptures).toEqual(['q2-chapter-9', 'q2-final']);

    const next = applyDictationGameCheck(
      prestiged,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(next.reward.ngoId).toBe('q3-ngo-1');
    expect(next.profile.journey.ngos).toEqual(['q2-ngo-80', 'q2-ngo-81', 'q3-ngo-1']);
  });

  it('keeps the final page when a completed journey is checked again', () => {
    const completed = applyDictationGameCheck(
      profile({
        journey: journeyWith({
          tribulation: 81,
          runs: 0,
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

describe('dictation game check on Quyển 2', () => {
  const runAt = (tribulation: number, runs: number, journey = {}) =>
    profile({ journey: journeyWith({ tribulation, runs, ...journey }) });

  it("fights Quyển 2's boss and opens its ngộ and chapter page on the second run", () => {
    const win = applyDictationGameCheck(
      runAt(8, 1),
      checkedResult({ correct: 10, total: 10 }),
      { now: NOW },
    );

    expect(win.reward.battle?.foe).toMatchObject({
      kind: 'boss',
      id: 'boss-kim-giac-ngan-giac',
      name: 'Kim Giác & Ngân Giác',
    });
    expect(win.reward.bossDefeated).toBe(true);
    expect(win.reward.ngoId).toBe('q2-ngo-9');
    expect(win.reward.scriptureId).toBe('q2-chapter-1');
    expect(win.profile.journey.ngos).toEqual(['q2-ngo-9']);
    expect(win.profile.journey.scriptures).toEqual(['q2-chapter-1']);
  });

  it('keeps the XP, counterattack and streak rules of Quyển 1 in every quyển', () => {
    const result = checkedResult({ correct: 6, wrong: 4, total: 10 });
    const quyen1 = applyDictationGameCheck(runAt(8, 0), result, { now: NOW });

    // Runs 1, 2 and 3 play Quyển 2, Quyển 3 and the Quyển 3 replay.
    for (const runs of [1, 2, 3]) {
      const outcome = applyDictationGameCheck(runAt(8, runs), result, {
        now: NOW,
      });
      expect(outcome.reward.xpDelta).toBe(quyen1.reward.xpDelta);
      expect(outcome.reward.streak).toBe(quyen1.reward.streak);
      expect(outcome.reward.battle?.hp).toBe(quyen1.reward.battle?.hp);
      expect(outcome.reward.battle?.damage).toBe(
        quyen1.reward.battle?.damage,
      );
      expect(outcome.profile.level).toBe(quyen1.profile.level);
      expect(outcome.profile.xp).toBe(quyen1.profile.xp);
    }
  });

  it("opens q2-final on check 81, partial against Quyển 2's own pages", () => {
    const quyen1Pages = [
      ...DICTATION_GAME_VOLUME_1.scriptures.map((page) => page.id),
      'final',
    ];
    const last = applyDictationGameCheck(
      runAt(80, 1, { scriptures: quyen1Pages }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
      { now: NOW },
    );

    expect(last.reward.scriptureId).toBe('q2-final');
    expect(last.profile.journey.scriptures).toEqual([
      ...quyen1Pages,
      'q2-final',
    ]);
    // Every Quyển 1 page is open, yet Quyển 2's summary is partial.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_2,
      ),
    ).toMatchObject({ volume: 2, complete: false, openedChapters: 0 });
    // Quyển 1's summary is untouched by the Quyển 2 page.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_1,
      ).complete,
    ).toBe(true);
  });

  it('counts the Quyển 2 summary complete once its nine pages are open', () => {
    const quyen2Pages = DICTATION_GAME_VOLUME_2.scriptures
      .slice(0, 8)
      .map((page) => page.id);
    const last = applyDictationGameCheck(
      runAt(80, 1, { scriptures: quyen2Pages }),
      checkedResult({ correct: 10, total: 10 }),
      { now: NOW },
    );

    expect(last.reward.scriptureId).toBe('q2-final');
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_2,
      ),
    ).toMatchObject({ volume: 2, complete: true, openedChapters: 9 });
  });
});

describe('dictation game check on Quyển 3', () => {
  const runAt = (tribulation: number, runs: number, journey = {}) =>
    profile({ journey: journeyWith({ tribulation, runs, ...journey }) });

  it("fights Quyển 3's boss and opens its ngộ and chapter page on the third run", () => {
    const win = applyDictationGameCheck(
      runAt(8, 2),
      checkedResult({ correct: 10, total: 10 }),
      { now: NOW },
    );

    expect(win.reward.battle?.foe).toMatchObject({
      kind: 'boss',
      id: 'boss-hoang-phong-quai',
      name: 'Hoàng Phong Quái',
    });
    expect(win.reward.bossDefeated).toBe(true);
    expect(win.reward.ngoId).toBe('q3-ngo-9');
    expect(win.reward.scriptureId).toBe('q3-chapter-1');
    expect(win.profile.journey.ngos).toEqual(['q3-ngo-9']);
    expect(win.profile.journey.scriptures).toEqual(['q3-chapter-1']);
  });

  it("opens q3-final on check 81, partial against Quyển 3's own pages", () => {
    const quyen1Pages = [
      ...DICTATION_GAME_VOLUME_1.scriptures.map((page) => page.id),
      'final',
    ];
    const last = applyDictationGameCheck(
      runAt(80, 2, { scriptures: quyen1Pages }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
      { now: NOW },
    );

    expect(last.reward.scriptureId).toBe('q3-final');
    expect(last.profile.journey.scriptures).toEqual([
      ...quyen1Pages,
      'q3-final',
    ]);
    // Every Quyển 1 page is open, yet Quyển 3's summary is partial.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_3,
      ),
    ).toMatchObject({ volume: 3, complete: false, openedChapters: 0 });
    // Quyển 1's summary is untouched by the Quyển 3 page.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_1,
      ).complete,
    ).toBe(true);
  });

  it('counts the Quyển 3 summary complete once its nine pages are open', () => {
    const quyen3Pages = DICTATION_GAME_VOLUME_3.scriptures
      .slice(0, 8)
      .map((page) => page.id);
    const last = applyDictationGameCheck(
      runAt(80, 2, { scriptures: quyen3Pages }),
      checkedResult({ correct: 10, total: 10 }),
      { now: NOW },
    );

    expect(last.reward.scriptureId).toBe('q3-final');
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_3,
      ),
    ).toMatchObject({ volume: 3, complete: true, openedChapters: 9 });
  });

  it('collects the Quyển 3 ids a replay run is still missing', () => {
    // Players already past run 2 when Quyển 3 shipped hold no q3- id yet.
    for (const runs of [3, 4, 6]) {
      const boss = applyDictationGameCheck(
        runAt(8, runs),
        checkedResult({ correct: 10, total: 10 }),
        { now: NOW },
      );

      expect(boss.reward.battle?.foe).toMatchObject({
        kind: 'boss',
        id: 'boss-hoang-phong-quai',
      });
      expect(boss.reward.bossDefeated).toBe(true);
      expect(boss.reward.ngoId).toBe('q3-ngo-9');
      expect(boss.reward.scriptureId).toBe('q3-chapter-1');
      expect(boss.profile.journey.ngos).toEqual(['q3-ngo-9']);
      expect(boss.profile.journey.scriptures).toEqual(['q3-chapter-1']);

      const last = applyDictationGameCheck(
        runAt(80, runs),
        checkedResult({ correct: 6, wrong: 4, total: 10 }),
        { now: NOW },
      );

      expect(last.reward.ngoId).toBe('q3-ngo-81');
      expect(last.reward.scriptureId).toBe('q3-final');
      expect(last.profile.journey.tribulation).toBe(81);
      expect(canPrestigeDictationGameProfile(last.profile)).toBe(true);
    }
  });

  it('completes a partial Quyển 3 summary when a replay beats the missing boss', () => {
    const held = [
      ...DICTATION_GAME_VOLUME_3.scriptures.slice(1).map((page) => page.id),
      'q3-final',
    ];
    const boss = applyDictationGameCheck(
      runAt(8, 3, { scriptures: held }),
      checkedResult({ correct: 10, total: 10 }),
      { now: NOW },
    );

    expect(boss.reward.scriptureId).toBe('q3-chapter-1');
    expect(
      dictationGameFinalStatus(
        boss.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_3,
      ),
    ).toMatchObject({ volume: 3, complete: true, openedChapters: 9 });
  });

  it('opens nothing on a replay of a fully collected Quyển 3', () => {
    const journey = {
      ngos: DICTATION_GAME_VOLUME_3.ngos.map((ngo) => ngo.id),
      scriptures: [
        ...DICTATION_GAME_VOLUME_3.scriptures.map((page) => page.id),
        'q3-final',
      ],
    };
    const result = checkedResult({ correct: 10, total: 10 });
    const boss = applyDictationGameCheck(runAt(8, 4, journey), result, {
      now: NOW,
    });
    const last = applyDictationGameCheck(runAt(80, 4, journey), result, {
      now: NOW,
    });

    expect(boss.reward.bossDefeated).toBe(true);
    expect(boss.reward.xpDelta).toBeGreaterThan(DICTATION_GAME_BOSS_XP);
    for (const outcome of [boss, last]) {
      // No reward id means the scripture dialog never opens on a replay.
      expect(outcome.reward.ngoId).toBeNull();
      expect(outcome.reward.scriptureId).toBeNull();
      expect(outcome.profile.journey.ngos).toEqual(journey.ngos);
      expect(outcome.profile.journey.scriptures).toEqual(journey.scriptures);
    }
  });
});
