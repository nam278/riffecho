/**
 * How long a whole run takes under the H1 rules: a learner who gets the same
 * share of every ten-word sentence right, 20 sentences a day, no skills.
 */
import { describe, expect, it } from 'vitest';

import {
  applyDictationGameCheck,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  isBossTribulation,
  type DictationGameState,
} from '@/lib/dictation-game';

const PER_DAY = 20;

function run(right: number) {
  let state: DictationGameState = {
    profile: createDefaultDictationGameProfile(0),
    play: createDefaultDictationGamePlay(),
  };
  const perBoss: number[] = [];
  let onBoss = 0;
  let sentences = 0;

  while (state.profile.journey.tribulation < 81) {
    const boss = isBossTribulation(state.profile.journey.tribulation + 1);
    const day = Math.floor(sentences / PER_DAY);
    state = applyDictationGameCheck(
      state,
      {
        correct: right,
        near: 0,
        missing: 0,
        wrong: 10 - right,
        total: 10,
        extras: [],
      },
      { now: new Date(2026, 0, 1 + day, 12).getTime() },
    );
    sentences += 1;
    if (boss) {
      onBoss += 1;
      if (isBossTribulation(state.profile.journey.tribulation)) {
        perBoss.push(onBoss);
        onBoss = 0;
      }
    }
    expect(sentences).toBeLessThan(1000);
  }

  const tiers = Object.values(state.play.tiers);
  return {
    sentences,
    perBoss,
    level: state.profile.level,
    xp: state.profile.xp,
    bestStreak: state.profile.bestStreak,
    ngos: state.profile.journey.ngos.length,
    pages: state.profile.journey.scriptures.length,
    rare: tiers.filter((tier) => tier === 'rare').length,
    epic: tiers.filter((tier) => tier === 'epic').length,
    days: state.play.days,
    rage: state.play.rage,
  };
}

describe('a whole run of 81 tribulations', () => {
  it('takes an 80% learner 108 sentences, 4 per boss', () => {
    const outcome = run(8);
    console.info('80%', JSON.stringify(outcome));

    expect(outcome.sentences).toBe(108);
    expect(outcome.perBoss).toEqual([4, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(outcome.ngos).toBe(81);
    expect(outcome.pages).toBe(10);
  });

  it('takes a 50% learner 144 sentences, 8 per boss', () => {
    const outcome = run(5);
    console.info('50%', JSON.stringify(outcome));

    expect(outcome.sentences).toBe(144);
    expect(outcome.perBoss).toEqual([8, 8, 8, 8, 8, 8, 8, 8, 8]);
    expect(outcome.ngos).toBe(81);
    expect(outcome.pages).toBe(10);
  });
});
