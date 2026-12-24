import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_BOSS_HP,
  DICTATION_GAME_BOSS_XP,
  DICTATION_GAME_MAX_LEVEL,
  DICTATION_GAME_PERFECT_XP,
  DICTATION_GAME_QUEST_XP,
  DICTATION_GAME_STREAK_ACCURACY,
  DICTATION_GAME_VOLUME_1,
  DICTATION_GAME_VOLUME_2,
  DICTATION_GAME_VOLUME_3,
  applyDictationGameCheck,
  applyDictationGameXp,
  canPrestigeDictationGameProfile,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  dictationGameAccuracy,
  dictationGameCardTier,
  dictationGameDayKey,
  dictationGameFinalStatus,
  dictationGameSentenceXp,
  dictationGameXpForNextLevel,
  isPerfectDictationResult,
  prestigeDictationGameProfile,
  prestigeDictationGameState,
  resetDictationGameProfile,
  type DictationGameCheckOptions,
  type DictationGameCheckedResult,
  type DictationGameJourney,
  type DictationGamePlay,
  type DictationGameProfile,
  type DictationGameState,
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

type Check = DictationGameCheckOptions & { play?: Partial<DictationGamePlay> };

/** One counted check from a profile and, optionally, a play state. */
function check(
  from: DictationGameProfile | DictationGameState,
  result: DictationGameCheckedResult,
  { play, ...options }: Check = {},
) {
  const state: DictationGameState =
    'profile' in from
      ? from
      : { profile: from, play: createDefaultDictationGamePlay() };
  return applyDictationGameCheck(
    { profile: state.profile, play: { ...state.play, ...play } },
    result,
    { now: NOW, ...options },
  );
}

/** `right` of ten words correct, the rest wrong. */
function tenWords(right: number): DictationGameCheckedResult {
  return checkedResult({ correct: right, wrong: 10 - right, total: 10 });
}

const PERFECT = checkedResult({ correct: 4, total: 4 });
/** A boss one blow from falling: any counted sentence finishes it. */
const FINISHING = { play: { bossDamage: DICTATION_GAME_BOSS_HP - 20 } };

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
    });
  });

  it('gains several levels in one step', () => {
    expect(applyDictationGameXp(1, 0, 250)).toEqual({
      level: 3,
      xp: 0,
      levelsGained: 2,
    });
    expect(applyDictationGameXp(2, 140, 20)).toEqual({
      level: 3,
      xp: 10,
      levelsGained: 1,
    });
  });

  it('never takes XP or a level away', () => {
    expect(applyDictationGameXp(4, 20, -400)).toEqual({
      level: 4,
      xp: 20,
      levelsGained: 0,
    });
    expect(applyDictationGameXp(DICTATION_GAME_MAX_LEVEL, 0, -10)).toEqual({
      level: DICTATION_GAME_MAX_LEVEL,
      xp: 0,
      levelsGained: 0,
    });
  });
});

describe('dictation game sentence rewards', () => {
  it('pays 10 XP per right or near word and charges nothing for mistakes', () => {
    expect(
      dictationGameSentenceXp(
        checkedResult({ correct: 7, near: 2, wrong: 1, total: 10 }),
      ),
    ).toBe(90);
    expect(
      dictationGameSentenceXp(
        checkedResult({
          correct: 7,
          missing: 2,
          wrong: 1,
          total: 10,
          extras: ['uh'],
        }),
      ),
    ).toBe(70);
    expect(dictationGameSentenceXp(tenWords(0))).toBe(0);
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
    const { profile: next, reward } = check(profile(), PERFECT, {
      now: NOW + 1,
    });

    expect(reward.baseXp).toBe(40);
    expect(reward.xpDelta).toBe(40 + DICTATION_GAME_PERFECT_XP);
    expect(reward.perfect).toBe(true);
    expect(next.xp).toBe(90);
    expect(next.totalPerfect).toBe(1);
    expect(next.totalSentences).toBe(1);
    expect(next.updatedAt).toBe(NOW + 1);
  });

  it('counts every counted check in totalSentences', () => {
    const { profile: next, reward } = check(
      profile({ totalSentences: 4, totalPerfect: 1 }),
      checkedResult({ correct: 1, wrong: 1, total: 2 }),
    );

    expect(reward.perfect).toBe(false);
    expect(next.totalSentences).toBe(5);
    expect(next.totalPerfect).toBe(1);
  });

  it('keeps XP and level on a bad sentence against a standing boss', () => {
    const { profile: next, reward } = check(
      profile({ level: 2, xp: 10, journey: journeyAt(8) }),
      tenWords(3),
    );

    expect(reward.bossDefeated).toBe(false);
    expect(reward.xpDelta).toBe(30);
    expect(next.level).toBe(2);
    expect(next.xp).toBe(40);
  });
});

describe('dictation game combo', () => {
  it('grows from 0.8, holds from 0.5 and resets below it', () => {
    const at = (right: number) =>
      check(profile({ streak: 4, bestStreak: 6 }), tenWords(right));

    expect(at(8).reward.accuracy).toBe(DICTATION_GAME_STREAK_ACCURACY);
    expect(at(8).profile.streak).toBe(5);
    expect(at(7).profile.streak).toBe(4);
    expect(at(5).profile.streak).toBe(4);
    expect(at(4).profile.streak).toBe(0);
    expect(at(4).profile.bestStreak).toBe(6);
    expect(at(8).reward.comboBefore).toBe(4);
    expect(at(8).reward.streak).toBe(5);
  });

  it('raises the best combo', () => {
    const next = check(profile({ streak: 6, bestStreak: 6 }), tenWords(10));

    expect(next.profile.bestStreak).toBe(7);
    expect(next.reward.bestStreak).toBe(7);
  });

  it('counts near misses as right words for accuracy', () => {
    expect(dictationGameAccuracy({ correct: 1, near: 0, total: 2 })).toBe(0.5);
    expect(dictationGameAccuracy({ correct: 1, near: 1, total: 2 })).toBe(1);
    expect(dictationGameAccuracy({ correct: 0, near: 0, total: 0 })).toBe(0);
  });
});

describe('dictation game minions', () => {
  it('always moves on, whatever the sentence', () => {
    const { profile: next, reward } = check(profile(), tenWords(0));

    expect(next.journey.tribulation).toBe(1);
    expect(reward.tribulation).toBe(1);
    expect(reward.chapter).toBe(1);
    expect(reward.battle?.foe.kind).toBe('minion');
    expect(reward.battle?.boss).toBeNull();
    expect(reward.ngoId).toBe('ngo-1');
  });

  it('is beaten from half right and runs away below that', () => {
    expect(check(profile(), tenWords(5)).reward.battle?.outcome).toBe(
      'defeated',
    );
    expect(check(profile(), tenWords(4)).reward.battle?.outcome).toBe('fled');
  });
});

describe('dictation game bosses', () => {
  const atBoss = (streak = 0) => profile({ streak, journey: journeyAt(8) });

  it('meets the chapter boss with 400 HP on every ninth tribulation', () => {
    const { profile: next, reward } = check(atBoss(), tenWords(5));

    expect(reward.battle?.foe.kind).toBe('boss');
    expect(reward.battle?.foe.name).toBe('Hỗn Thế Ma Vương');
    expect(DICTATION_GAME_BOSS_HP).toBe(400);
    expect(reward.battle?.boss).toEqual({
      damage: 50,
      multiplier: 1,
      hpBefore: 400,
      hpAfter: 350,
      hpMax: 400,
    });
    expect(reward.battle?.outcome).toBe('hit');
    expect(next.journey.tribulation).toBe(8);
    expect(reward.tribulation).toBe(8);
    expect(reward.ngoId).toBeNull();
    expect(next.journey.ngos).toEqual([]);
  });

  it('scales the damage with accuracy and the combo after the sentence', () => {
    const { reward } = check(atBoss(4), tenWords(9));

    expect(reward.streak).toBe(5);
    expect(reward.battle?.boss?.multiplier).toBe(1.25);
    // 100 * 0.9 * 1.25 = 112.5, rounded.
    expect(reward.battle?.boss?.damage).toBe(113);
  });

  it('stops counting the combo at 10', () => {
    const { reward } = check(atBoss(20), tenWords(10));

    expect(reward.battle?.boss?.multiplier).toBe(1.5);
    expect(reward.battle?.boss?.damage).toBe(150);
  });

  it('always takes at least 20 HP', () => {
    const { reward, play } = check(atBoss(), tenWords(0));

    expect(reward.battle?.boss?.damage).toBe(20);
    expect(play.bossDamage).toBe(20);
  });

  it('carries the damage over until the boss falls, then opens its rewards', () => {
    let current = check(atBoss(), tenWords(7));
    expect(current.play.bossDamage).toBe(70);
    for (let index = 0; index < 4; index += 1) {
      current = check(current, tenWords(7));
    }
    expect(current.play.bossDamage).toBe(350);
    expect(current.profile.journey.tribulation).toBe(8);

    const fall = check(current, tenWords(7));

    expect(fall.reward.battle?.outcome).toBe('defeated');
    expect(fall.reward.battle?.boss?.hpBefore).toBe(50);
    expect(fall.reward.battle?.boss?.hpAfter).toBe(0);
    expect(fall.reward.bossDefeated).toBe(true);
    expect(fall.reward.xpDelta).toBe(70 + DICTATION_GAME_BOSS_XP);
    expect(fall.play.bossDamage).toBe(0);
    expect(fall.profile.journey.tribulation).toBe(9);
    expect(fall.reward.ngoId).toBe('ngo-9');
    expect(fall.reward.scriptureId).toBe('chapter-1');
  });

  it('gives a fresh run every page and line however weak the sentences', () => {
    let current: DictationGameState = {
      profile: profile(),
      play: createDefaultDictationGamePlay(),
    };
    for (let index = 0; index < 400; index += 1) {
      if (current.profile.journey.tribulation === 81) break;
      current = check(current, tenWords(3));
    }

    expect(current.profile.journey.tribulation).toBe(81);
    expect(current.profile.journey.ngos).toHaveLength(81);
    expect(current.profile.journey.scriptures).toEqual([
      ...DICTATION_GAME_VOLUME_1.scriptures.map((page) => page.id),
      'final',
    ]);
  });

  it('ignores boss damage left over when a minion is next', () => {
    const { play } = check(profile(), tenWords(5), {
      play: { bossDamage: 120 },
    });

    expect(play.bossDamage).toBe(0);
  });

  it('stops at tribulation 81 until prestige', () => {
    const { profile: next, reward } = check(
      profile({ journey: journeyAt(81) }),
      checkedResult({ correct: 5, total: 5 }),
    );

    expect(next.journey.tribulation).toBe(81);
    expect(reward.tribulation).toBe(81);
    expect(reward.chapter).toBe(9);
    expect(reward.battle).toBeNull();
  });
});

describe('dictation game rage', () => {
  it('fills by accuracy, with 5 more for a perfect sentence', () => {
    expect(check(profile(), tenWords(9)).play.rage).toBe(14);
    expect(check(profile(), PERFECT).play.rage).toBe(20);
    expect(check(profile(), tenWords(0)).play.rage).toBe(0);
    expect(
      check(profile(), PERFECT, { play: { rage: 95 } }).reward.rage,
    ).toEqual({ before: 95, after: 100, gained: 5, spent: 0 });
  });
});

describe('dictation game skills', () => {
  const atBoss = (streak = 0) => profile({ streak, journey: journeyAt(8) });

  it('Phân Thân doubles the damage on a boss', () => {
    const outcome = check(atBoss(4), tenWords(9), {
      play: { rage: 78 },
      skill: 'clone',
    });

    expect(outcome.reward.battle?.boss).toMatchObject({
      damage: 226,
      multiplier: 2.5,
      hpAfter: 174,
    });
    expect(outcome.reward.skill).toEqual({ id: 'clone', used: true });
    expect(outcome.reward.rage).toEqual({
      before: 78,
      after: 32,
      gained: 14,
      spent: 60,
    });
    expect(outcome.play.rage).toBe(32);
  });

  it('keeps the Phân Thân rage when no boss is in front', () => {
    const outcome = check(profile(), tenWords(9), {
      play: { rage: 78 },
      skill: 'clone',
    });

    expect(outcome.reward.skill).toEqual({ id: 'clone', used: false });
    expect(outcome.play.rage).toBe(92);
  });

  it('Hộ Thể keeps a combo that would reset', () => {
    const outcome = check(profile({ streak: 6 }), tenWords(3), {
      play: { rage: 50 },
      skill: 'shield',
    });

    expect(outcome.profile.streak).toBe(6);
    expect(outcome.reward.skill).toEqual({ id: 'shield', used: true });
    expect(outcome.play.rage).toBe(25);
  });

  it('keeps the Hộ Thể rage when the combo was safe or empty', () => {
    for (const [streak, right] of [
      [6, 6],
      [0, 1],
    ] as const) {
      const outcome = check(profile({ streak }), tenWords(right), {
        play: { rage: 50 },
        skill: 'shield',
      });

      expect(outcome.reward.skill).toEqual({ id: 'shield', used: false });
      expect(outcome.reward.rage.spent).toBe(0);
    }
  });

  it('Hỏa Nhãn gives the new card one tier more', () => {
    const outcome = check(profile(), tenWords(6), {
      play: { rage: 40 },
      skill: 'eyes',
    });

    expect(outcome.reward.card).toEqual({
      id: 'ngo-1',
      tier: 'rare',
      change: 'new',
    });
    expect(outcome.play.tiers).toEqual({ 'ngo-1': 'rare' });
    expect(outcome.reward.skill).toEqual({ id: 'eyes', used: true });
  });

  it('keeps the Hỏa Nhãn rage when no card can get better', () => {
    const perfect = check(profile(), PERFECT, {
      play: { rage: 40 },
      skill: 'eyes',
    });
    // Boss standing and too weak a sentence to lift anything.
    const nothing = check(atBoss(), tenWords(6), {
      play: { rage: 40 },
      skill: 'eyes',
    });

    for (const outcome of [perfect, nothing]) {
      expect(outcome.reward.skill).toEqual({ id: 'eyes', used: false });
      expect(outcome.reward.rage.spent).toBe(0);
    }
  });

  it('spends nothing on a skill there is not enough rage for', () => {
    const outcome = check(atBoss(), tenWords(9), {
      play: { rage: 59 },
      skill: 'clone',
    });

    expect(outcome.reward.skill).toEqual({ id: 'clone', used: false });
    expect(outcome.reward.battle?.boss?.damage).toBe(95);
    expect(outcome.play.rage).toBe(73);
  });

  it('reports no skill when none was armed', () => {
    expect(check(profile(), PERFECT).reward.skill).toBeNull();
  });
});

describe('dictation game cards', () => {
  /** A standing boss: the check opens no ngộ. */
  const holding = (ngos: string[], runs = 0) =>
    profile({ journey: journeyWith({ tribulation: 8, runs, ngos }) });

  it('gives a new ngộ the tier of its sentence and stores only above Thường', () => {
    const common = check(profile(), tenWords(7));
    const rare = check(profile(), tenWords(8));
    const epic = check(profile(), PERFECT);

    expect(common.reward.card).toEqual({
      id: 'ngo-1',
      tier: 'common',
      change: 'new',
    });
    expect(common.play.tiers).toEqual({});
    expect(rare.play.tiers).toEqual({ 'ngo-1': 'rare' });
    expect(epic.play.tiers).toEqual({ 'ngo-1': 'epic' });
    expect(
      dictationGameCardTier(createDefaultDictationGamePlay(), 'ngo-1'),
    ).toBe('common');
  });

  it('lifts one held card when a good sentence opens nothing new', () => {
    const outcome = check(holding(['ngo-5', 'ngo-2']), tenWords(8));

    expect(outcome.reward.ngoId).toBeNull();
    expect(outcome.reward.card).toEqual({
      id: 'ngo-2',
      tier: 'rare',
      change: 'lifted',
    });
    expect(outcome.play.tiers).toEqual({ 'ngo-2': 'rare' });
  });

  it('lifts the lowest tier first, then the quyển in play, then the lowest number', () => {
    const byTier = check(holding(['ngo-2', 'q2-ngo-3']), tenWords(9), {
      play: { tiers: { 'ngo-2': 'rare' } },
    });
    const byVolume = check(holding(['ngo-7', 'q2-ngo-3'], 1), tenWords(9));
    const topTier = check(holding(['ngo-2', 'ngo-5']), PERFECT, {
      play: { tiers: { 'ngo-2': 'epic', 'ngo-5': 'rare' } },
    });

    expect(byTier.reward.card?.id).toBe('q2-ngo-3');
    expect(byVolume.reward.card?.id).toBe('q2-ngo-3');
    expect(topTier.reward.card).toEqual({
      id: 'ngo-5',
      tier: 'epic',
      change: 'lifted',
    });
  });

  it('lifts two tiers with Hỏa Nhãn', () => {
    const outcome = check(holding(['ngo-2']), tenWords(8), {
      play: { rage: 40 },
      skill: 'eyes',
    });

    expect(outcome.reward.card).toEqual({
      id: 'ngo-2',
      tier: 'epic',
      change: 'lifted',
    });
    expect(outcome.reward.skill).toEqual({ id: 'eyes', used: true });
  });

  it('charges Hỏa Nhãn nothing when the card would reach that tier anyway', () => {
    // The card is Hiếm already, so a perfect sentence can only make it epic.
    const lifted = check(holding(['ngo-2']), PERFECT, {
      skill: 'eyes',
      play: { rage: 100, tiers: { 'ngo-2': 'rare' } },
    });

    expect(lifted.reward.card).toMatchObject({ tier: 'epic' });
    expect(lifted.reward.skill).toEqual({ id: 'eyes', used: false });
    expect(lifted.reward.rage.spent).toBe(0);
  });

  it('lifts nothing under 0.8 or when every held card is Cực phẩm', () => {
    expect(check(holding(['ngo-2']), tenWords(7)).reward.card).toBeNull();
    expect(
      check(holding(['ngo-2']), PERFECT, {
        play: { tiers: { 'ngo-2': 'epic' } },
      }).reward.card,
    ).toBeNull();
  });
});

describe('dictation game days and quests', () => {
  const day = (number: number, hour = 12) =>
    new Date(2026, 11, number, hour).getTime();
  const fresh = (): DictationGameState => ({
    profile: profile(),
    play: createDefaultDictationGamePlay(),
  });

  it('names the local calendar day', () => {
    expect(dictationGameDayKey(day(3, 0))).toBe('2026-12-03');
    expect(dictationGameDayKey(day(3, 23))).toBe('2026-12-03');
    expect(dictationGameDayKey(day(4, 0))).toBe('2026-12-04');
  });

  it('counts each studied day once and keeps the last seven', () => {
    let current = fresh();
    for (const number of [1, 1, 2, 5, 9, 10, 11, 12, 13]) {
      current = check(current, tenWords(5), { now: day(number) });
    }

    expect(current.play.days).toBe(8);
    expect(current.play.week).toEqual(
      [2, 5, 9, 10, 11, 12, 13].map((number) => dictationGameDayKey(day(number))),
    );
  });

  it('pays the nine-sentence quest once a day, inside the level-up maths', () => {
    let current = check(fresh(), tenWords(5), { now: day(1) });
    for (let index = 1; index < 8; index += 1) {
      current = check(current, tenWords(5), { now: day(1) });
      expect(current.reward.quests).toEqual([]);
    }
    const before = current.profile;

    const ninth = check(current, tenWords(5), { now: day(1) });

    // The ninth tribulation is a boss: 50 XP sentence plus the quest.
    expect(ninth.reward.quests).toEqual(['sentences']);
    expect(ninth.reward.xpDelta).toBe(50 + DICTATION_GAME_QUEST_XP);
    expect(
      applyDictationGameXp(before.level, before.xp, ninth.reward.xpDelta),
    ).toMatchObject({ level: ninth.profile.level, xp: ninth.profile.xp });

    const tenth = check(ninth, tenWords(5), { now: day(1) });
    expect(tenth.reward.quests).toEqual([]);
    expect(tenth.play.quests.sentences).toBe(9);

    const tomorrow = check(tenth, tenWords(5), { now: day(2) });
    expect(tomorrow.play.quests.sentences).toBe(1);
  });

  it('pays the combo quest when the combo reaches 5', () => {
    let current = check(fresh(), tenWords(9));
    for (let index = 0; index < 3; index += 1) {
      current = check(current, tenWords(9));
    }
    const fifth = check(current, tenWords(9));
    const sixth = check(fifth, tenWords(9));

    expect(current.reward.quests).not.toContain('combo');
    expect(fifth.reward.quests).toContain('combo');
    expect(sixth.reward.quests).not.toContain('combo');
  });

  it('pays the combo quest only for combo built that day', () => {
    // Yesterday left a combo of ten.
    let current = check(profile({ streak: 10 }), tenWords(9), { now: day(2) });
    expect(current.reward.quests).toEqual([]);
    expect(current.play.quests.combo).toBe(1);
    expect(current.reward.streak).toBe(11);

    for (let index = 0; index < 3; index += 1) {
      current = check(current, tenWords(9), { now: day(2) });
    }
    // A held sentence keeps what today built.
    current = check(current, tenWords(6), { now: day(2) });
    expect(current.reward.quests).not.toContain('combo');

    current = check(current, tenWords(9), { now: day(2) });
    expect(current.reward.quests).toContain('combo');
  });

  it('starts the day combo over after a miss, and keeps the best one', () => {
    let current = fresh();
    for (let index = 0; index < 3; index += 1) {
      current = check(current, tenWords(9), { now: day(2) });
    }
    current = check(current, tenWords(2), { now: day(2) });
    expect(current.play.quests).toMatchObject({ combo: 3, run: 0 });

    current = check(current, tenWords(9), { now: day(2) });
    expect(current.play.quests).toMatchObject({ combo: 3, run: 1 });
  });

  it('counts new and lifted cards from Hiếm up for the card quest', () => {
    const first = check(fresh(), tenWords(8));
    const common = check(first, tenWords(6));
    const second = check(common, tenWords(8));
    // A standing boss lifts a held card instead of opening one.
    const third = check(
      {
        profile: {
          ...second.profile,
          journey: { ...second.profile.journey, tribulation: 8 },
        },
        play: second.play,
      },
      tenWords(8),
    );

    expect(second.play.quests.cards).toBe(2);
    expect(third.reward.card?.change).toBe('lifted');
    expect(third.reward.quests).toEqual(['cards']);
  });
});

describe('dictation game ngộ and scripture unlocks', () => {
  it('opens the matching ngộ line on every counted check', () => {
    const first = check(
      profile(),
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(first.profile.journey.ngos).toEqual(['ngo-1']);
    expect(first.reward.ngoId).toBe('ngo-1');
    expect(first.reward.scriptureId).toBeNull();

    const second = check(
      first.profile,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(second.profile.journey.ngos).toEqual(['ngo-1', 'ngo-2']);
    expect(second.reward.ngoId).toBe('ngo-2');
  });

  it('opens a chapter page only when the boss falls', () => {
    const win = check(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
    );

    expect(win.reward.bossDefeated).toBe(true);
    expect(win.profile.journey.scriptures).toEqual(['chapter-1']);
    expect(win.reward.scriptureId).toBe('chapter-1');
    expect(win.profile.journey.ngos).toContain('ngo-9');
    expect(win.reward.ngoId).toBe('ngo-9');

    const loss = check(
      profile({ journey: journeyAt(8) }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
    );

    expect(loss.reward.bossDefeated).toBe(false);
    expect(loss.profile.journey.scriptures).toEqual([]);
    expect(loss.reward.scriptureId).toBeNull();
    expect(loss.profile.journey.ngos).toEqual([]);
  });

  it('opens the final page only when the boss of 81 falls', () => {
    const win = check(
      profile({ journey: journeyAt(80) }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
    );

    expect(win.reward.bossDefeated).toBe(true);
    expect(win.profile.journey.scriptures).toEqual(['chapter-9', 'final']);
    expect(win.reward.scriptureId).toBe('final');
    expect(win.reward.ngoId).toBe('ngo-81');
    expect(win.profile.journey.ngos).toEqual(['ngo-81']);

    const standing = check(
      profile({ journey: journeyAt(80) }),
      tenWords(6),
    );

    expect(standing.reward.bossDefeated).toBe(false);
    expect(standing.profile.journey.tribulation).toBe(80);
    expect(standing.profile.journey.scriptures).toEqual([]);
    expect(standing.reward.scriptureId).toBeNull();
  });

  it('does not reopen pages or lines already stored', () => {
    const replay = check(
      profile({
        journey: journeyWith({
          tribulation: 8,
          runs: 0,
          scriptures: ['chapter-1'],
          ngos: ['ngo-1', 'ngo-8'],
        }),
      }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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
    let state = check(profile(), PERFECT);
    while (state.profile.journey.tribulation < 18) {
      state = check(state, PERFECT);
    }
    const current = state.profile;

    expect(current.journey.ngos).toEqual(
      Array.from({ length: 18 }, (_, index) => `ngo-${index + 1}`),
    );
    expect(current.journey.scriptures).toEqual(['chapter-1', 'chapter-2']);
  });

  it('keeps Quyển 1 collections through Thỉnh Kinh and opens Quyển 2 ids next', () => {
    const completed = check(
      profile({ level: 9, xp: 30, journey: journeyAt(80) }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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

    const next = check(
      prestiged,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(next.reward.ngoId).toBe('q2-ngo-1');
    expect(next.profile.journey.ngos).toEqual(['ngo-81', 'q2-ngo-1']);
    expect(next.profile.journey.scriptures).toEqual(['chapter-9', 'final']);
  });

  it('opens Quyển 3 ids after the second Thỉnh Kinh, keeping Quyển 2 collections', () => {
    const completed = check(
      profile({
        journey: journeyWith({
          tribulation: 80,
          runs: 1,
          scriptures: ['q2-chapter-9'],
          ngos: ['q2-ngo-80'],
        }),
      }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
    );
    expect(completed.reward.scriptureId).toBe('q2-final');

    const prestiged = prestigeDictationGameProfile(completed.profile);
    expect(prestiged.journey.runs).toBe(2);
    expect(prestiged.journey.scriptures).toEqual(['q2-chapter-9', 'q2-final']);

    const next = check(
      prestiged,
      checkedResult({ correct: 4, total: 4 }),
    );

    expect(next.reward.ngoId).toBe('q3-ngo-1');
    expect(next.profile.journey.ngos).toEqual(['q2-ngo-80', 'q2-ngo-81', 'q3-ngo-1']);
  });

  it('keeps the final page when a completed journey is checked again', () => {
    const completed = check(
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
    expect(completed.reward.card).toEqual({
      id: 'ngo-81',
      tier: 'rare',
      change: 'lifted',
    });
    expect(completed.profile.journey.scriptures).toEqual(['final']);
    expect(completed.profile.journey.ngos).toEqual(['ngo-81']);
  });
});

describe('dictation game prestige and reset', () => {
  it('Thỉnh Kinh forgets only the boss damage of the play state', () => {
    const play = {
      ...createDefaultDictationGamePlay(),
      rage: 70,
      bossDamage: 120,
      days: 3,
      tiers: { 'ngo-1': 'epic' as const },
    };

    const next = prestigeDictationGameState(
      { profile: profile({ journey: journeyAt(81) }), play },
      NOW,
    );

    expect(next.profile.journey.runs).toBe(1);
    expect(next.play).toEqual({ ...play, bossDamage: 0 });
  });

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
    const win = check(
      runAt(8, 1),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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

  it('keeps the XP, damage and streak rules of Quyển 1 in every quyển', () => {
    const result = checkedResult({ correct: 6, wrong: 4, total: 10 });
    const quyen1 = check(runAt(8, 0), result, { now: NOW });

    // Runs 1, 2 and 3 play Quyển 2, Quyển 3 and the Quyển 3 replay.
    for (const runs of [1, 2, 3]) {
      const outcome = check(runAt(8, runs), result, {
        now: NOW,
      });
      expect(outcome.reward.xpDelta).toBe(quyen1.reward.xpDelta);
      expect(outcome.reward.streak).toBe(quyen1.reward.streak);
      expect(outcome.reward.battle?.boss).toEqual(quyen1.reward.battle?.boss);
      expect(outcome.profile.level).toBe(quyen1.profile.level);
      expect(outcome.profile.xp).toBe(quyen1.profile.xp);
    }
  });

  it("opens q2-final on check 81, partial against Quyển 2's own pages", () => {
    const quyen1Pages = [
      ...DICTATION_GAME_VOLUME_1.scriptures.map((page) => page.id),
      'final',
    ];
    const last = check(
      runAt(80, 1, { scriptures: quyen1Pages }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
      FINISHING,
    );

    expect(last.reward.scriptureId).toBe('q2-final');
    expect(last.profile.journey.scriptures).toEqual([
      ...quyen1Pages,
      'q2-chapter-9',
      'q2-final',
    ]);
    // Every Quyển 1 page is open, yet Quyển 2's summary is partial.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_2,
      ),
    ).toMatchObject({ volume: 2, complete: false, openedChapters: 1 });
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
    const last = check(
      runAt(80, 1, { scriptures: quyen2Pages }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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
    const win = check(
      runAt(8, 2),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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
    const last = check(
      runAt(80, 2, { scriptures: quyen1Pages }),
      checkedResult({ correct: 6, wrong: 4, total: 10 }),
      FINISHING,
    );

    expect(last.reward.scriptureId).toBe('q3-final');
    expect(last.profile.journey.scriptures).toEqual([
      ...quyen1Pages,
      'q3-chapter-9',
      'q3-final',
    ]);
    // Every Quyển 1 page is open, yet Quyển 3's summary is partial.
    expect(
      dictationGameFinalStatus(
        last.profile.journey.scriptures,
        DICTATION_GAME_VOLUME_3,
      ),
    ).toMatchObject({ volume: 3, complete: false, openedChapters: 1 });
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
    const last = check(
      runAt(80, 2, { scriptures: quyen3Pages }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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
      const boss = check(
        runAt(8, runs),
        checkedResult({ correct: 10, total: 10 }),
        FINISHING,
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

      const last = check(
        runAt(80, runs),
        checkedResult({ correct: 6, wrong: 4, total: 10 }),
        FINISHING,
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
    const boss = check(
      runAt(8, 3, { scriptures: held }),
      checkedResult({ correct: 10, total: 10 }),
      FINISHING,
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
    const boss = check(runAt(8, 4, journey), result, FINISHING);
    const last = check(runAt(80, 4, journey), result, FINISHING);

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

describe('dictation game reward words', () => {
  const words = (overrides: Partial<DictationGameCheckedResult>) =>
    applyDictationGameCheck(
      { profile: profile(), play: createDefaultDictationGamePlay() },
      checkedResult(overrides),
      { now: NOW },
    ).reward.words;

  it('counts the right words the accuracy is made of', () => {
    expect(words({ correct: 6, near: 1, wrong: 3, total: 10 })).toEqual({
      right: 7,
      total: 10,
    });
  });

  it('leaves near words out when under half are exact', () => {
    expect(words({ correct: 2, near: 5, wrong: 3, total: 10 })).toEqual({
      right: 2,
      total: 10,
    });
  });
});
