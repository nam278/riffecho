import { describe, expect, it } from 'vitest';

import { dictationGameHud } from '@/features/dictation-game/rules';
import {
  createDefaultDictationGameProfile,
  DICTATION_GAME_MAX_LEVEL,
  type DictationGameProfile,
} from '@/lib/dictation-game';

import { TEST_DICTATION_GAME_VOLUMES } from '@/tests/fixtures/dictation-game-volumes';

const NOW = Date.UTC(2026, 11, 9);

function profileAt(
  tribulation: number,
  overrides: Partial<DictationGameProfile> = {},
): DictationGameProfile {
  const base = createDefaultDictationGameProfile(NOW);
  return {
    ...base,
    ...overrides,
    journey: { ...base.journey, tribulation },
  };
}

describe('dictation game HUD model', () => {
  it('shows level, XP, streak and the upcoming boss with its HP', () => {
    const hud = dictationGameHud(
      profileAt(8, { level: 3, xp: 120, streak: 5, bestStreak: 9 }),
      12,
    );

    expect(hud).toMatchObject({
      level: 3,
      xp: 120,
      xpToNextLevel: 200,
      maxLevel: false,
      streak: 5,
      tribulation: 8,
      totalTribulations: 81,
      chapterNumber: 1,
      chapterName: 'Thạch Hầu Xuất Thế',
      complete: false,
    });
    expect(hud.foe).toEqual({
      id: 'boss-hon-the-ma-vuong',
      kind: 'boss',
      name: 'Hỗn Thế Ma Vương',
      hp: 96,
    });
  });

  it('moves to the next chapter after the ninth tribulation', () => {
    const hud = dictationGameHud(profileAt(9), 8);

    expect(hud.chapterNumber).toBe(2);
    expect(hud.chapterName).toBe('Ngũ Hành Sơn');
    expect(hud.foe).toEqual({
      id: 'minion-tieu-yeu-ca-phe',
      kind: 'minion',
      name: 'Tiểu Yêu Cà Phê',
      hp: 64,
    });
  });

  it('starts at chapter 1 with the first minion before any check', () => {
    const hud = dictationGameHud(profileAt(0), 4);

    expect(hud.tribulation).toBe(0);
    expect(hud.chapterNumber).toBe(1);
    expect(hud.foe).toEqual({
      id: 'minion-tieu-yeu-ca-phe',
      kind: 'minion',
      name: 'Tiểu Yêu Cà Phê',
      hp: 32,
    });
  });

  it('omits HP when the current sentence is already answered', () => {
    const hud = dictationGameHud(profileAt(4), 0);

    expect(hud.foe).toEqual({
      id: 'minion-tieu-yeu-deadline',
      kind: 'minion',
      name: 'Tiểu Yêu Hạn Chót',
      hp: null,
    });
  });

  it('has no foe and marks the journey complete at 81', () => {
    const hud = dictationGameHud(profileAt(81), 10);

    expect(hud.complete).toBe(true);
    expect(hud.foe).toBeNull();
    expect(hud.chapterNumber).toBe(9);
    expect(hud.chapterName).toBe('Linh Sơn');
    expect(hud.tribulation).toBe(81);
  });

  it('floors the level cap without inventing a next level', () => {
    const hud = dictationGameHud(
      profileAt(12, { level: DICTATION_GAME_MAX_LEVEL, xp: 0 }),
      10,
    );

    expect(hud.maxLevel).toBe(true);
    expect(hud.xpToNextLevel).toBe(5000);
  });

  it('names the volume the run plays (only Quyển 1 ships today)', () => {
    const first = profileAt(4);
    const replay = {
      ...profileAt(4),
      journey: { ...profileAt(4).journey, runs: 3 },
    };

    expect(dictationGameHud(first, 6).volumeNumber).toBe(1);
    expect(dictationGameHud(replay, 6).volumeNumber).toBe(1);
  });
});

describe('dictation game HUD model on a later volume', () => {
  it("reads the chapter and foe from the run's volume", () => {
    const secondRun = {
      ...profileAt(8),
      journey: { ...profileAt(8).journey, runs: 1 },
    };
    const hud = dictationGameHud(secondRun, 6, TEST_DICTATION_GAME_VOLUMES);

    expect(hud.volumeNumber).toBe(2);
    expect(hud.chapterName).toBe('Thạch Hầu Xuất Thế (Q2)');
    expect(hud.foe).toMatchObject({
      id: 'q2-boss-hon-the-ma-vuong',
      kind: 'boss',
      name: 'Hỗn Thế Ma Vương (Q2)',
    });
  });
});
