import { describe, expect, it } from 'vitest';

import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_VOLUMES,
  type DictationGameReward,
} from '@riff/lib/dictation-game';

import { dictationGameHudView } from '@/state/game-hud-view';

const PLAY = createDefaultDictationGamePlay();

function reward(
  overrides: Partial<DictationGameReward> = {},
): DictationGameReward {
  return {
    baseXp: 100,
    xpDelta: 150,
    perfect: true,
    accuracy: 1,
    comboBefore: 0,
    streak: 1,
    bestStreak: 1,
    levelsGained: 0,
    tribulation: 1,
    chapter: 1,
    battle: null,
    bossDefeated: false,
    ngoId: null,
    scriptureId: null,
    card: null,
    rage: { before: 0, after: 20, gained: 20, spent: 0 },
    skill: null,
    quests: [],
    ...overrides,
  };
}

const FOE = {
  kind: 'minion' as const,
  id: 'minion-tieu-yeu-ca-phe',
  name: 'Tiểu Yêu Cà Phê',
  title: 'Quái Vật Thức Khuya',
};

describe('dictationGameHudView', () => {
  it('renders a fresh profile at level 1 with no reward line', () => {
    const profile = createDefaultDictationGameProfile(0);
    const view = dictationGameHudView(profile, PLAY, null);
    expect(view.level).toBe(1);
    expect(view.xp).toBe(0);
    expect(view.xpNext).toBe(100);
    expect(view.xpPercent).toBe(0);
    expect(view.tribulation).toBe(0);
    expect(view.tribulationTotal).toBe(DICTATION_GAME_JOURNEY_TRIBULATIONS);
    expect(view.rewardLine).toBeNull();
  });

  it('composes the reward line with XP, perfect, level-up and ngộ text', () => {
    const volume = DICTATION_GAME_VOLUMES[0]!;
    const ngo = volume.ngos[0]!;
    const profile = {
      ...createDefaultDictationGameProfile(0),
      level: 2,
      xp: 20,
      streak: 3,
      journey: {
        tribulation: 1,
        runs: 0,
        scriptures: [],
        ngos: [ngo.id],
      },
    };
    const view = dictationGameHudView(
      profile,
      PLAY,
      reward({ ngoId: ngo.id, levelsGained: 1 }),
    );
    expect(view.rewardLine).toContain('+150 XP');
    expect(view.rewardLine).toContain('Hoàn hảo!');
    expect(view.rewardLine).toContain('Lên cấp 2!');
    expect(view.rewardLine).toContain(ngo.text);
  });

  it('names the opened scripture page by title', () => {
    const volume = DICTATION_GAME_VOLUMES[0]!;
    const page = volume.scriptures[0]!;
    const view = dictationGameHudView(
      createDefaultDictationGameProfile(0),
      PLAY,
      reward({
        ngoId: null,
        perfect: false,
        xpDelta: 100,
        scriptureId: page.id,
        bossDefeated: true,
      }),
    );
    expect(view.rewardLine).toContain(page.title);
    expect(view.rewardLine).toContain('Hạ boss!');
    expect(view.rewardLine).not.toContain('Hoàn hảo!');
  });

  it('returns no reward line when nothing happened (0 XP, no unlock)', () => {
    const view = dictationGameHudView(
      createDefaultDictationGameProfile(0),
      PLAY,
      reward({ xpDelta: 0, perfect: false, baseXp: 0 }),
    );
    expect(view.rewardLine).toBeNull();
  });

  it('shows the HP left while a boss is the next encounter', () => {
    const base = createDefaultDictationGameProfile(0);
    const atBoss = { ...base, journey: { ...base.journey, tribulation: 8 } };

    expect(
      dictationGameHudView(atBoss, { ...PLAY, bossDamage: 120 }, null).boss,
    ).toEqual({ hp: 280, hpMax: 400 });
    expect(dictationGameHudView(base, PLAY, null).boss).toBeNull();
  });

  it('says what a boss lost and when a minion ran away, never a penalty', () => {
    const profile = createDefaultDictationGameProfile(0);
    const hit = dictationGameHudView(
      profile,
      PLAY,
      reward({
        xpDelta: 40,
        perfect: false,
        battle: {
          foe: FOE,
          outcome: 'hit',
          boss: {
            damage: 40,
            multiplier: 1,
            hpBefore: 300,
            hpAfter: 260,
            hpMax: 300,
          },
        },
      }),
    );
    const fled = dictationGameHudView(
      profile,
      PLAY,
      reward({
        xpDelta: 0,
        perfect: false,
        battle: { foe: FOE, outcome: 'fled', boss: null },
      }),
    );

    expect(hit.rewardLine).toBe('+40 XP · Boss mất 40 HP');
    expect(fled.rewardLine).toBe('Tiểu Yêu Cà Phê chạy mất');
  });

  it('says when a daily quest paid into the XP', () => {
    const view = dictationGameHudView(
      createDefaultDictationGameProfile(0),
      PLAY,
      reward({ xpDelta: 90, perfect: false, quests: ['sentences'] }),
    );

    expect(view.rewardLine).toBe('+90 XP · Xong nhiệm vụ ngày!');
  });
});
