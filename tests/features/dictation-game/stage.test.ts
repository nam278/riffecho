import { describe, expect, it } from 'vitest';

import {
  DICTATION_GAME_STAGE_BATTLE_MS,
  DICTATION_GAME_STAGE_IDLE,
  dictationGameStageBeat,
} from '@/features/dictation-game/stage';
import type {
  DictationGameBattle,
  DictationGameReward,
} from '@/lib/dictation-game';

function battle(overrides: Partial<DictationGameBattle> = {}): DictationGameBattle {
  return {
    foe: {
      kind: 'minion',
      id: 'minion-tieu-yeu-ca-phe',
      name: 'Tiểu Yêu Cà Phê',
      title: 'Quái Vật Thức Khuya',
    },
    turn: 'player',
    damage: 32,
    hp: 40,
    defeated: false,
    ...overrides,
  };
}

function reward(
  overrides: Partial<DictationGameReward> = {},
): DictationGameReward {
  return {
    baseXp: 32,
    xpDelta: 32,
    perfect: false,
    accuracy: 0.8,
    streak: 1,
    bestStreak: 1,
    levelsGained: 0,
    levelsLost: 0,
    tribulation: 1,
    chapter: 1,
    battle: battle(),
    bossDefeated: false,
    ngoId: 'ngo-1',
    scriptureId: null,
    ...overrides,
  };
}

const BOSS = {
  kind: 'boss' as const,
  id: 'boss-hon-the-ma-vuong',
  chapter: 1,
  name: 'Hỗn Thế Ma Vương',
  title: 'Ma Vương Thử Việc',
  taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
};

describe('dictation game stage beat', () => {
  it('is idle before the first counted check', () => {
    expect(dictationGameStageBeat(null)).toEqual(DICTATION_GAME_STAGE_IDLE);
    expect(DICTATION_GAME_STAGE_BATTLE_MS).toBe(1500);
  });

  it('lunges the player and shakes the foe on a player turn', () => {
    const beat = dictationGameStageBeat(reward());

    expect(beat).toMatchObject({
      turn: 'player',
      playerPose: 'attack',
      foePose: 'hurt',
      stamp: 'VẢ!',
      damageText: '-32',
      damageTarget: 'foe',
      playerHit: false,
      foeHit: true,
      foeDefeated: false,
    });
  });

  it('marks a fallen boss with the defeat stamp and pose', () => {
    const beat = dictationGameStageBeat(
      reward({
        xpDelta: 180,
        bossDefeated: true,
        battle: battle({
          foe: BOSS,
          damage: 80,
          hp: 64,
          defeated: true,
        }),
      }),
    );

    expect(beat).toMatchObject({
      turn: 'player',
      playerPose: 'attack',
      foePose: 'defeat',
      stamp: 'HẠ GỤC!',
      damageText: '-80',
      damageTarget: 'foe',
      foeDefeated: true,
      bossDefeated: true,
    });
  });

  it('keeps the attack stamp for a defeated minion', () => {
    const beat = dictationGameStageBeat(
      reward({
        battle: battle({ damage: 40, hp: 40, defeated: true }),
      }),
    );

    expect(beat.stamp).toBe('VẢ!');
    expect(beat.foePose).toBe('defeat');
    expect(beat.foeDefeated).toBe(true);
    expect(beat.bossDefeated).toBe(false);
  });

  it('recoils the player on a foe turn', () => {
    const beat = dictationGameStageBeat(
      reward({
        xpDelta: -40,
        accuracy: 0.4,
        battle: battle({ turn: 'foe', damage: 40 }),
      }),
    );

    expect(beat).toMatchObject({
      turn: 'foe',
      playerPose: 'hurt',
      foePose: 'attack',
      stamp: 'BỊ VẢ!',
      damageText: '-40 XP',
      damageTarget: 'player',
      playerHit: true,
      foeHit: false,
      foeDefeated: false,
    });
  });

  it('freezes both sides on an exact draw', () => {
    const beat = dictationGameStageBeat(
      reward({
        xpDelta: 0,
        accuracy: 0.5,
        battle: battle({ turn: 'draw', damage: 32 }),
      }),
    );

    expect(beat).toMatchObject({
      turn: 'draw',
      playerPose: 'idle',
      foePose: 'idle',
      stamp: 'HÒA!',
      damageText: null,
      damageTarget: null,
      playerHit: false,
      foeHit: false,
    });
  });

  it('shows the victory pose after the journey is complete', () => {
    const beat = dictationGameStageBeat(
      reward({ battle: null, tribulation: 81, chapter: 9 }),
    );

    expect(beat).toMatchObject({
      turn: 'victory',
      playerPose: 'victory',
      foePose: 'idle',
      stamp: null,
      damageText: null,
    });
  });
});
