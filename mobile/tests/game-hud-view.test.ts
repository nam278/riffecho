import { describe, expect, it } from 'vitest';

import {
  chapterNumberForTribulation,
  createDefaultDictationGameProfile,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_VOLUMES,
  type DictationGameReward,
} from '@riff/lib/dictation-game';

import { dictationGameHudView } from '@/state/game-hud-view';

function reward(
  overrides: Partial<DictationGameReward> = {},
): DictationGameReward {
  return {
    baseXp: 100,
    xpDelta: 150,
    perfect: true,
    accuracy: 1,
    streak: 1,
    bestStreak: 1,
    levelsGained: 0,
    levelsLost: 0,
    tribulation: 1,
    chapter: 1,
    battle: null,
    bossDefeated: false,
    ngoId: null,
    scriptureId: null,
    ...overrides,
  };
}

describe('dictationGameHudView', () => {
  it('renders a fresh profile at level 1 with no reward line', () => {
    const profile = createDefaultDictationGameProfile(0);
    const view = dictationGameHudView(profile, null);
    expect(view.level).toBe(1);
    expect(view.xp).toBe(0);
    expect(view.xpNext).toBe(100);
    expect(view.xpPercent).toBe(0);
    expect(view.tribulation).toBe(0);
    expect(view.tribulationTotal).toBe(DICTATION_GAME_JOURNEY_TRIBULATIONS);
    expect(view.chapter).toBe(chapterNumberForTribulation(0));
    expect(view.volumeName).toBe('Quyển 1');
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
      reward({ ngoId: ngo.id, levelsGained: 1 }),
    );
    expect(view.rewardLine).toContain('+150 XP');
    expect(view.rewardLine).toContain('Hoàn hảo!');
    expect(view.rewardLine).toContain('Lên cấp 2!');
    expect(view.rewardLine).toContain(ngo.text);
    expect(view.chapter).toBe(1);
  });

  it('names the opened scripture page by title', () => {
    const volume = DICTATION_GAME_VOLUMES[0]!;
    const page = volume.scriptures[0]!;
    const view = dictationGameHudView(
      createDefaultDictationGameProfile(0),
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
      reward({ xpDelta: 0, perfect: false, baseXp: 0 }),
    );
    expect(view.rewardLine).toBeNull();
  });

  it('shows a negative XP delta without the perfect tag', () => {
    const view = dictationGameHudView(
      createDefaultDictationGameProfile(0),
      reward({ xpDelta: -20, perfect: false, baseXp: -20 }),
    );
    expect(view.rewardLine).toContain('-20 XP');
    expect(view.rewardLine).not.toContain('Hoàn hảo!');
  });
});
