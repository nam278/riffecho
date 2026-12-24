import { describe, expect, it } from 'vitest';

import {
  dictationGameBattlePage,
  dictationGameNgoCardView,
  dictationGameTierCounts,
  dictationGameBattleView,
} from '@/components/game/battle-view';
import {
  DICTATION_GAME_VOLUME_1,
  applyDictationGameCheck,
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
  type DictationGameCheckedResult,
  type DictationGamePlay,
  type DictationGameProfile,
  type DictationGameSkill,
} from '@/lib/dictation-game';

const NOW = Date.UTC(2026, 11, 9);
const BOSS = DICTATION_GAME_VOLUME_1.bosses[0]!;

function profileAt(
  tribulation: number,
  overrides: Partial<DictationGameProfile> = {},
): DictationGameProfile {
  const profile = createDefaultDictationGameProfile(NOW);
  return {
    ...profile,
    journey: {
      ...profile.journey,
      tribulation,
      ngos: DICTATION_GAME_VOLUME_1.ngos.slice(0, tribulation).map((n) => n.id),
    },
    ...overrides,
  };
}

function playWith(overrides: Partial<DictationGamePlay> = {}): DictationGamePlay {
  return { ...createDefaultDictationGamePlay(), ...overrides };
}

function result(
  overrides: Partial<DictationGameCheckedResult> = {},
): DictationGameCheckedResult {
  return {
    correct: 10,
    near: 0,
    missing: 0,
    wrong: 0,
    total: 10,
    extras: [],
    ...overrides,
  };
}

const HALF = result({ correct: 4, wrong: 6 });

function view(
  profile: DictationGameProfile,
  play: DictationGamePlay = playWith(),
  armedSkill: DictationGameSkill | null = null,
) {
  return dictationGameBattleView({ profile, play, reward: null, armedSkill });
}

function after(
  profile: DictationGameProfile,
  play: DictationGamePlay,
  checked: DictationGameCheckedResult,
  skill: DictationGameSkill | null = null,
) {
  const next = applyDictationGameCheck({ profile, play }, checked, {
    now: NOW,
    skill,
  });
  return {
    ...dictationGameBattleView({
      profile: next.profile,
      play: next.play,
      reward: next.reward,
      armedSkill: null,
    }),
    reward: next.reward,
  };
}

const skill = (model: ReturnType<typeof view>, id: DictationGameSkill) =>
  model.skills.find((entry) => entry.id === id)!;

describe('the foe ahead', () => {
  it('shows a minion with the sentence of the chapter it stands for', () => {
    const model = view(profileAt(12));
    expect(model.foe.boss).toBe(false);
    expect(model.meter).toEqual({
      percent: 100,
      ghost: 100,
      text: 'Kiếp 4/9',
      label: 'Kiếp 4 trên 9',
    });
    expect(model.result).toBeNull();
  });

  it('shows the boss with what is left of its HP', () => {
    const model = view(profileAt(8), playWith({ bossDamage: 100 }));
    expect(model.foe).toMatchObject({
      id: BOSS.id,
      name: BOSS.name,
      boss: true,
    });
    expect(model.meter).toMatchObject({
      percent: 75,
      ghost: 75,
      text: '300/400',
      label: `Máu ${BOSS.name} 300 trên 400`,
    });
  });

  it('shows Linh Sơn once the journey is complete', () => {
    const model = view(profileAt(81));
    expect(model.foe).toMatchObject({ id: null, name: 'Linh Sơn' });
    expect(model.meter.text).toBe('81/81');
  });

  it('carries the level, combo and rage', () => {
    const model = view(
      profileAt(0, { level: 4, streak: 6 }),
      playWith({ rage: 78 }),
    );
    expect(model).toMatchObject({ level: 4, combo: 6, rage: 78 });
  });
});

describe('skill chips', () => {
  it('names, prices and says what each skill does', () => {
    const model = view(profileAt(8), playWith({ rage: 100 }));
    expect(model.skills.map((s) => [s.name, s.note, s.state])).toEqual([
      ['Hộ Thể', 'Giữ combo · 30', 'ready'],
      ['Hỏa Nhãn', 'Thẻ +1 · 40', 'ready'],
      ['Phân Thân', 'Đòn ×2 · 60', 'ready'],
    ]);
  });

  it('locks a skill the rage does not cover', () => {
    const model = view(profileAt(8), playWith({ rage: 35 }));
    expect(skill(model, 'shield').state).toBe('ready');
    expect(skill(model, 'eyes')).toMatchObject({
      state: 'locked',
      note: 'Cần 40 nộ',
      label: 'Hỏa Nhãn, thẻ tăng một bậc: cần 40 nộ',
    });
  });

  it('marks the armed skill in words, not only colour', () => {
    const model = view(profileAt(8), playWith({ rage: 70 }), 'clone');
    expect(skill(model, 'clone')).toMatchObject({
      state: 'armed',
      note: 'Đang bật · 60',
      label: 'Phân Thân, đòn boss nhân đôi: đang bật, 60 nộ',
    });
    expect(model.armed).toBe('clone');
  });

  it('keeps Phân Thân for bosses', () => {
    const model = view(profileAt(2), playWith({ rage: 100 }));
    expect(skill(model, 'clone')).toMatchObject({
      state: 'locked',
      note: 'Chỉ boss · 60',
    });
  });

  it('still lets an armed Phân Thân be put away before a minion', () => {
    const model = view(profileAt(2), playWith({ rage: 100 }), 'clone');
    expect(skill(model, 'clone').state).toBe('armed');
  });
});

describe('after a counted check', () => {
  it('holds the boss just hit, with the damage and the HP it lost', () => {
    const model = after(profileAt(8), playWith(), result({ correct: 9, wrong: 1 }));
    const damage = model.reward.battle!.boss!.damage;
    expect(model.foe.id).toBe(BOSS.id);
    expect(model.meter.ghost).toBe(100);
    expect(model.meter.percent).toBe(((400 - damage) / 400) * 100);
    expect(model.meter.text).toBe(`${400 - damage}/400`);
    expect(model.result).toMatchObject({
      right: 9,
      total: 10,
      badge: `−${damage}`,
      outcome: 'hit',
      comboUp: true,
    });
    expect(model.result!.announce).toBe(
      `Trúng 9/10 từ, ${BOSS.name} mất ${damage} máu, một thẻ lên bậc Hiếm, cộng ${model.reward.xpDelta} XP.`,
    );
  });

  it('empties the minion just beaten and names the new card', () => {
    const model = after(profileAt(3), playWith(), result({ correct: 9, wrong: 1 }));
    expect(model.meter).toMatchObject({ percent: 0, text: 'Kiếp 4/9' });
    expect(model.result).toMatchObject({ badge: 'Hạ!', outcome: 'defeated' });
    expect(model.result!.card).toEqual({
      tier: 'rare',
      tierName: 'Hiếm',
      changeName: 'Thẻ mới',
      text: DICTATION_GAME_VOLUME_1.ngos[3]!.text,
      place: 'Quyển 1 · Chặng 1',
    });
    expect(model.result!.announce).toContain('thẻ Hiếm mới');
  });

  it('keeps a minion that ran off standing', () => {
    const model = after(profileAt(3), playWith(), HALF);
    expect(model.meter.percent).toBe(100);
    expect(model.result).toMatchObject({ badge: 'Chạy!', outcome: 'fled' });
    expect(model.result!.card).toMatchObject({
      tier: 'common',
      tierName: 'Thường',
    });
  });

  it('says a lifted card went up a tier', () => {
    const model = after(profileAt(8), playWith(), result());
    expect(model.result!.card).toMatchObject({
      tierName: 'Hiếm',
      changeName: 'Lên bậc',
    });
    expect(model.result!.announce).toContain('một thẻ lên bậc Hiếm');
  });

  it('has no card and a plain note when a standing boss takes a weak hit', () => {
    const model = after(profileAt(8), playWith(), HALF);
    expect(model.result!.card).toBeNull();
    expect(model.result!.note).toMatch(/^Boss còn \d+ máu$/);
  });

  it('says the fallen boss and the page it left', () => {
    const model = after(profileAt(8), playWith({ bossDamage: 399 }), result());
    const page = DICTATION_GAME_VOLUME_1.scriptures[0]!;
    expect(model.meter).toMatchObject({ percent: 0, text: '0/400' });
    expect(model.result).toMatchObject({ outcome: 'defeated', badge: 'Hạ!' });
    expect(model.result!.announce).toContain(`hạ ${BOSS.name}`);
    expect(model.result!.announce).toContain(`mở trang “${page.title}”`);
  });

  it('tells what a skill did', () => {
    const held = after(
      profileAt(8, { streak: 6 }),
      playWith({ rage: 40 }),
      HALF,
      'shield',
    );
    expect(held.combo).toBe(6);
    expect(held.result).toMatchObject({
      used: 'shield',
      note: expect.stringContaining('giữ combo'),
    });
    expect(held.result!.announce).toContain('Hộ Thể giữ combo ×6');

    const doubled = after(profileAt(8), playWith({ rage: 60 }), result(), 'clone');
    expect(doubled.result!.used).toBe('clone');
    expect(doubled.result!.announce).toContain('Phân Thân đánh đôi');
  });

  it('does not claim a skill that kept its rage', () => {
    const model = after(
      profileAt(8),
      playWith({ rage: 40 }),
      result(),
      'shield',
    );
    expect(model.result!.used).toBeNull();
  });

  it('announces a new level', () => {
    const model = after(
      profileAt(0, { level: 1, xp: 99 }),
      playWith({}),
      result(),
    );
    expect(model.result!.announce).toMatch(/, lên cấp \d+\.$/);
  });

  it('says the new level where the XP stands', () => {
    const model = after(
      profileAt(0, { level: 1, xp: 99 }),
      playWith({}),
      result(),
    );
    expect(model.level).toBeGreaterThan(1);
    expect(model.result!.xp).toBe(`Lên cấp ${model.level}`);
  });
});

describe('the page a fallen boss leaves', () => {
  const page = DICTATION_GAME_VOLUME_1.scriptures[0]!;

  it('names the boss, the page and what the hit earned', () => {
    const model = after(profileAt(8), playWith({ bossDamage: 399 }), result());
    const view = dictationGameBattlePage(page.id, model.reward)!;
    expect(view).toMatchObject({
      heading: 'Hạ boss!',
      bossId: BOSS.id,
      bossLine: `${BOSS.name} đã ngã`,
      stamp: 'Chân kinh · Quyển 1 · Chặng 1',
      title: page.title,
      moral: page.moral,
      gain: `+${model.reward.xpDelta} XP · Combo ×${model.reward.streak}`,
    });
    expect(view.paragraphs.length).toBeGreaterThan(0);
  });

  it('says nothing about a combo or XP the check did not have', () => {
    const model = after(
      profileAt(8, { level: 5 }),
      playWith({ bossDamage: 399 }),
      result({ correct: 0, wrong: 10 }),
    );
    expect(model.result!.xp).toBe('+100 XP');
    expect(dictationGameBattlePage(page.id, model.reward)!.gain).toBe('+100 XP');

    const nothing = after(profileAt(8), playWith(), result({ correct: 0, wrong: 10 }));
    expect(nothing.result!.xp).toBeNull();
  });

  it('claims no XP for a page the shown reward did not open', () => {
    expect(dictationGameBattlePage(page.id, null)!.gain).toBeNull();
  });

  it('greets Linh Sơn on the last page', () => {
    const view = dictationGameBattlePage(
      DICTATION_GAME_VOLUME_1.final.id,
      null,
    )!;
    expect(view).toMatchObject({
      heading: 'Tới Linh Sơn!',
      stamp: 'Tổng kết · Quyển 1',
    });
  });

  it('is nothing for an unknown id', () => {
    expect(dictationGameBattlePage('chapter-99', null)).toBeNull();
  });
});

describe('a card of the collection', () => {
  it('is the large card of one held line', () => {
    const ngo = DICTATION_GAME_VOLUME_1.ngos[11]!;

    expect(dictationGameNgoCardView(ngo.id, 'epic')).toEqual({
      tier: 'epic',
      tierName: 'Cực phẩm',
      changeName: null,
      text: ngo.text,
      place: 'Quyển 1 · Chặng 2 · Ngộ #12',
    });
  });

  it('is nothing for an unknown id', () => {
    expect(dictationGameNgoCardView('ngo-999', 'common')).toBeNull();
  });
});

describe('cards by tier', () => {
  it('counts the held cards of one quyển', () => {
    const play = {
      ...createDefaultDictationGamePlay(),
      tiers: { 'ngo-2': 'epic', 'ngo-3': 'rare', 'q2-ngo-1': 'epic' },
    } as const;

    expect(
      dictationGameTierCounts(play, ['ngo-1', 'ngo-2', 'ngo-3', 'q2-ngo-1'], 1),
    ).toEqual({ common: 1, rare: 1, epic: 1 });
  });
});
