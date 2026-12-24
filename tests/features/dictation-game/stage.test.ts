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

const BOSS = {
  kind: 'boss' as const,
  id: 'boss-hon-the-ma-vuong',
  chapter: 1,
  name: 'Hỗn Thế Ma Vương',
  title: 'Ma Vương Thử Việc',
  taunt: 'Thử việc lương 85%, nhiệt huyết phải 100%. Còn thắc mắc gì không em?',
};

function battle(
  overrides: Partial<DictationGameBattle> = {},
): DictationGameBattle {
  return {
    foe: {
      kind: 'minion',
      id: 'minion-tieu-yeu-ca-phe',
      name: 'Tiểu Yêu Cà Phê',
      title: 'Quái Vật Thức Khuya',
    },
    outcome: 'defeated',
    boss: null,
    ...overrides,
  };
}

function bossBattle(damage: number, hpAfter: number): DictationGameBattle {
  return {
    foe: BOSS,
    outcome: hpAfter === 0 ? 'defeated' : 'hit',
    boss: {
      damage,
      multiplier: 1,
      hpBefore: hpAfter + damage,
      hpAfter,
      hpMax: 300,
    },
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
    comboBefore: 0,
    streak: 1,
    bestStreak: 1,
    levelsGained: 0,
    tribulation: 1,
    chapter: 1,
    battle: battle(),
    bossDefeated: false,
    ngoId: 'ngo-1',
    scriptureId: null,
    card: null,
    rage: { before: 0, after: 12, gained: 12, spent: 0 },
    skill: null,
    quests: [],
    ...overrides,
  };
}

describe('dictation game stage beat', () => {
  it('is idle before the first counted check', () => {
    expect(dictationGameStageBeat(null)).toEqual(DICTATION_GAME_STAGE_IDLE);
    expect(DICTATION_GAME_STAGE_BATTLE_MS).toBe(1500);
  });

  it('lunges at a standing boss and shows the HP it lost', () => {
    const beat = dictationGameStageBeat(
      reward({ battle: bossBattle(88, 212) }),
    );

    expect(beat).toEqual({
      turn: 'player',
      playerPose: 'attack',
      foePose: 'hurt',
      stamp: 'VẢ!',
      damageText: '-88',
      foeHit: true,
      foeDefeated: false,
      bossDefeated: false,
    });
  });

  it('marks a fallen boss with the defeat stamp and pose', () => {
    const beat = dictationGameStageBeat(
      reward({ bossDefeated: true, battle: bossBattle(88, 0) }),
    );

    expect(beat).toMatchObject({
      turn: 'player',
      playerPose: 'attack',
      foePose: 'defeat',
      stamp: 'HẠ GỤC!',
      damageText: '-88',
      foeDefeated: true,
      bossDefeated: true,
    });
  });

  it('beats a minion with the attack stamp and no HP number', () => {
    const beat = dictationGameStageBeat(reward());

    expect(beat).toMatchObject({
      turn: 'player',
      stamp: 'VẢ!',
      foePose: 'defeat',
      damageText: null,
      foeDefeated: true,
      bossDefeated: false,
    });
  });

  it('lets a minion run away without hitting anyone', () => {
    const beat = dictationGameStageBeat(
      reward({ accuracy: 0.2, battle: battle({ outcome: 'fled' }) }),
    );

    expect(beat).toEqual({
      ...DICTATION_GAME_STAGE_IDLE,
      turn: 'fled',
      stamp: 'CHẠY MẤT!',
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
