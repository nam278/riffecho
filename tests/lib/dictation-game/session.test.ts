import { describe, expect, it } from 'vitest';

import {
  applyDictationGameCheck,
  applyDictationGameCommand,
  countDictationGameCheck,
  createDefaultDictationGameProfile,
  dictationGameCheckKey,
  dictationGameSessionBase,
  prestigeDictationGameSession,
  resetDictationGameSession,
  type DictationGameCheckedResult,
  type DictationGameProfile,
  type DictationGameReward,
} from '@/lib/dictation-game';

const NOW = Date.UTC(2026, 11, 9);

function checkedResult(
  overrides: Partial<DictationGameCheckedResult> = {},
): DictationGameCheckedResult {
  return {
    correct: 4,
    near: 0,
    missing: 0,
    wrong: 0,
    total: 4,
    extras: [],
    ...overrides,
  };
}

function profileWith(
  overrides: Partial<DictationGameProfile> = {},
): DictationGameProfile {
  return { ...createDefaultDictationGameProfile(NOW), ...overrides };
}

describe('dictation game panel accumulator', () => {
  it('keys a segment per video and keeps a stable no-video key', () => {
    expect(dictationGameCheckKey('vid-a', 'seg_1')).toBe('vid-a|seg_1');
    expect(dictationGameCheckKey('vid-b', 'seg_1')).not.toBe(
      dictationGameCheckKey('vid-a', 'seg_1'),
    );
    expect(dictationGameCheckKey('vid-a', 'seg_2')).not.toBe(
      dictationGameCheckKey('vid-a', 'seg_1'),
    );
    expect(dictationGameCheckKey(null, 'seg_1')).toBe('no-video|seg_1');
    expect(dictationGameCheckKey(null, 'seg_1')).toBe(
      dictationGameCheckKey(null, 'seg_1'),
    );
  });

  it('does not commit a sentence with nothing to grade', () => {
    const start = profileWith({ streak: 4, bestStreak: 4 });
    const key = dictationGameCheckKey('vid-a', 'seg_1');
    const counted = new Set<string>();
    const outcome = countDictationGameCheck(
      start,
      counted,
      key,
      checkedResult({ correct: 0, total: 0 }),
    );

    expect(outcome.reward).toBeNull();
    expect(outcome.profile).toBe(start);
    expect(outcome.counted.has(key)).toBe(false);
  });

  it('applies the first check for a key and records it', () => {
    const start = profileWith();
    const key = dictationGameCheckKey('vid-a', 'seg_1');
    const outcome = countDictationGameCheck(
      start,
      new Set(),
      key,
      checkedResult(),
      { now: NOW + 5 },
    );

    expect(outcome.reward).not.toBeNull();
    expect(outcome.profile.journey.tribulation).toBe(1);
    expect(outcome.profile.totalSentences).toBe(1);
    expect(outcome.profile.updatedAt).toBe(NOW + 5);
    expect(outcome.counted.has(key)).toBe(true);
  });

  it('does not farm a retried segment in the same panel session', () => {
    const key = dictationGameCheckKey('vid-a', 'seg_1');
    const first = countDictationGameCheck(
      profileWith(),
      new Set(),
      key,
      checkedResult(),
      { now: NOW },
    );

    const retry = countDictationGameCheck(
      first.profile,
      first.counted,
      key,
      checkedResult({ correct: 4, total: 4 }),
      { now: NOW + 100 },
    );

    expect(retry.reward).toBeNull();
    expect(retry.profile).toBe(first.profile);
    expect(retry.counted).toBe(first.counted);
  });

  it('shares one counted key between Nghe chép and Luyện', () => {
    // Both modes report the same `videoId + segment.id`; the mode is not part
    // of the key, so a sentence checked in Nghe chép never pays again when the
    // learner then checks it in Luyện (and the other way around).
    const key = dictationGameCheckKey('vid-a', 'seg_7');
    const dictation = countDictationGameCheck(
      profileWith(),
      new Set(),
      key,
      checkedResult({ correct: 2, total: 3 }),
      { now: NOW },
    );
    const drill = countDictationGameCheck(
      dictation.profile,
      dictation.counted,
      key,
      checkedResult(),
      { now: NOW + 50 },
    );

    expect(dictation.reward).not.toBeNull();
    expect(drill.reward).toBeNull();
    expect(drill.profile).toBe(dictation.profile);
    expect(drill.counted).toBe(dictation.counted);
    expect(drill.counted.size).toBe(1);
  });

  it('accumulates different segments and videos', () => {
    let profile = profileWith();
    let counted = new Set<string>();

    const first = countDictationGameCheck(
      profile,
      counted,
      dictationGameCheckKey('vid-a', 'seg_1'),
      checkedResult(),
      { now: NOW },
    );
    profile = first.profile;
    counted = new Set(first.counted);

    const second = countDictationGameCheck(
      profile,
      counted,
      dictationGameCheckKey('vid-a', 'seg_2'),
      checkedResult(),
      { now: NOW + 10 },
    );
    profile = second.profile;
    counted = new Set(second.counted);

    // The same segment id on another video is a new sentence.
    const third = countDictationGameCheck(
      profile,
      counted,
      dictationGameCheckKey('vid-b', 'seg_1'),
      checkedResult(),
      { now: NOW + 20 },
    );

    expect(third.profile.journey.tribulation).toBe(3);
    expect(third.profile.totalSentences).toBe(3);
    expect(third.counted.size).toBe(3);
  });

  it('matches applyDictationGameCheck for a counted check', () => {
    const start = profileWith({ level: 2, xp: 30, streak: 2 });
    const key = dictationGameCheckKey('vid-a', 'seg_1');
    const result = checkedResult({ near: 1, correct: 3 });

    const accumulated = countDictationGameCheck(
      start,
      new Set(),
      key,
      result,
      { now: NOW + 1 },
    );
    const direct = applyDictationGameCheck(start, result, { now: NOW + 1 });

    expect(accumulated.profile).toEqual(direct.profile);
    expect(accumulated.reward).toEqual(direct.reward);
  });

  it('reaches the chapter boss on the ninth distinct check', () => {
    let profile = profileWith();
    let counted = new Set<string>();
    let lastReward: DictationGameReward | null = null;

    for (let index = 0; index < 9; index += 1) {
      const outcome = countDictationGameCheck(
        profile,
        counted,
        dictationGameCheckKey('vid-a', `seg_${index}`),
        checkedResult({ correct: 1, total: 1 }),
        { now: NOW + index },
      );
      profile = outcome.profile;
      counted = new Set(outcome.counted);
      lastReward = outcome.reward;
    }

    expect(profile.journey.tribulation).toBe(9);
    expect(lastReward?.battle?.foe.kind).toBe('boss');
    expect(lastReward?.battle?.foe.name).toBe('Hỗn Thế Ma Vương');
    expect(lastReward?.bossDefeated).toBe(true);
    expect(lastReward?.tribulation).toBe(9);
    expect(lastReward?.chapter).toBe(1);
    expect(counted.size).toBe(9);
  });

  it('leaves the input set untouched', () => {
    const counted = new Set<string>();
    countDictationGameCheck(
      profileWith(),
      counted,
      dictationGameCheckKey('vid-a', 'seg_1'),
      checkedResult(),
      { now: NOW },
    );

    expect(counted.size).toBe(0);
  });
});

function journeyAt(
  tribulation: number,
  overrides: Partial<DictationGameProfile['journey']> = {},
): DictationGameProfile['journey'] {
  return {
    ...createDefaultDictationGameProfile(NOW).journey,
    ...overrides,
    tribulation,
  };
}

describe('dictation game session transitions', () => {
  it('refuses to prestige before tribulation 81 and keeps refs unchanged', () => {
    const profile = profileWith({ journey: journeyAt(80) });
    const counted = new Set(['vid-a|seg_1']);

    const outcome = prestigeDictationGameSession(profile, counted, NOW + 5);

    expect(outcome.prestiged).toBe(false);
    expect(outcome.profile).toBe(profile);
    expect(outcome.counted).toBe(counted);
  });

  it('prestiges at 81 and keeps the panel-session counted set', () => {
    const profile = profileWith({
      level: 9,
      journey: journeyAt(81, { runs: 1 }),
    });
    const counted = new Set(['vid-a|seg_1']);

    const outcome = prestigeDictationGameSession(profile, counted, NOW + 5);

    expect(outcome.prestiged).toBe(true);
    expect(outcome.profile.journey).toEqual({
      tribulation: 0,
      runs: 2,
      scriptures: [],
      ngos: [],
    });
    expect(outcome.profile.level).toBe(9);
    expect(outcome.profile.updatedAt).toBe(NOW + 5);
    expect(outcome.counted).toBe(counted);
    expect(outcome.counted.has('vid-a|seg_1')).toBe(true);
  });

  it('resets the profile and clears the panel-session counted set', () => {
    const counted = new Set(['vid-a|seg_1', 'vid-a|seg_2']);

    const outcome = resetDictationGameSession(NOW + 7);

    expect(outcome.profile).toEqual(createDefaultDictationGameProfile(NOW + 7));
    expect(outcome.counted).not.toBe(counted);
    expect(outcome.counted.size).toBe(0);
    expect(counted.size).toBe(2);
  });

  it('pays a previously counted key again after a reset', () => {
    const key = dictationGameCheckKey('vid-a', 'seg_1');
    const result = checkedResult();

    const first = countDictationGameCheck(
      profileWith(),
      new Set(),
      key,
      result,
      { now: NOW },
    );
    expect(first.reward).not.toBeNull();

    const duplicate = countDictationGameCheck(
      first.profile,
      first.counted,
      key,
      result,
      { now: NOW + 1 },
    );
    expect(duplicate.reward).toBeNull();

    // Xoá hành trình owns the counting slate; the game hook clears its own
    // set and a fresh check of the same sentence must pay again.
    const reset = resetDictationGameSession(NOW + 2);
    const afterReset = countDictationGameCheck(
      reset.profile,
      reset.counted,
      key,
      result,
      { now: NOW + 3 },
    );
    expect(afterReset.reward).not.toBeNull();
  });
});

describe('dictation game session base after a storage read', () => {
  it('starts from the stored profile, or a fresh one when nothing is stored', () => {
    const stored = profileWith({ level: 9 });

    expect(dictationGameSessionBase(null, stored, NOW)).toBe(stored);
    expect(dictationGameSessionBase(null, null, NOW)).toEqual(
      createDefaultDictationGameProfile(NOW),
    );
  });

  it('never lets a late read undo a RIFFECHO_QUYEN already applied', () => {
    // Game off: QUYEN #1 reads and advances the stored journey. The game is
    // switched on meanwhile, QUYEN #2 waits for the load, and the load read
    // that started before #1 was written returns the stale journey.
    const stale = profileWith();
    const first = applyDictationGameCommand(
      stale,
      { action: 'volume', targetRuns: null },
      NOW,
    ).profile;

    const base = dictationGameSessionBase(first, stale, NOW);
    const second = applyDictationGameCommand(
      base,
      { action: 'volume', targetRuns: null },
      NOW,
    ).profile;

    expect(base).toBe(first);
    expect(second.journey.runs).toBe(2);
  });
});
