/**
 * View model of the Tây Du Ký battle panel (ticket H2), shared by the
 * extension and the mobile app. Pure: the stored profile and play state say
 * what stands ahead, and the reward of the check being shown says what just
 * happened. No rule is computed here; React only lays this out.
 */

import {
  DICTATION_GAME_BOSS_HP,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  DICTATION_GAME_SKILL_COSTS,
  DICTATION_GAME_TRIBULATIONS_PER_CHAPTER,
  dictationGameCardTier,
  dictationGameNgoEntryById,
  dictationGameScriptureParagraphs,
  dictationGameScripturePage,
  dictationGameVolumeByNumber,
  dictationGameVolumeForProfile,
  foeForTribulation,
  type DictationGamePlay,
  type DictationGameProfile,
  type DictationGameReward,
  type DictationGameSkill,
  type DictationGameTier,
} from '@/lib/dictation-game';

export const BATTLE_SKILL_NAMES: Record<DictationGameSkill, string> = {
  shield: 'Hộ Thể',
  eyes: 'Hỏa Nhãn',
  clone: 'Phân Thân',
};

/** What a skill does: short on the chip, in full for a screen reader. */
const SKILL_EFFECTS: Record<
  DictationGameSkill,
  { short: string; long: string; done: string }
> = {
  shield: {
    short: 'Giữ combo',
    long: 'giữ combo khi câu sai nhiều',
    done: 'giữ combo',
  },
  eyes: { short: 'Thẻ +1', long: 'thẻ tăng một bậc', done: 'thẻ thêm một bậc' },
  clone: { short: 'Đòn ×2', long: 'đòn boss nhân đôi', done: 'đánh đôi' },
};

const SKILL_ORDER: readonly DictationGameSkill[] = ['shield', 'eyes', 'clone'];

/** Stamped over a beaten foe, in the panel and on the boss page. */
export const BATTLE_DEFEATED_STAMP = 'Hạ!';

export const BATTLE_TIER_NAMES: Record<DictationGameTier, string> = {
  common: 'Thường',
  rare: 'Hiếm',
  epic: 'Cực phẩm',
};

export type BattleSkillView = {
  id: DictationGameSkill;
  name: string;
  /** `locked`: the rage does not cover it, or it cannot act on this foe. */
  state: 'ready' | 'armed' | 'locked';
  note: string;
  /** Accessible name: the skill, its effect, its cost or state. */
  label: string;
};

export type BattleCardView = {
  tier: DictationGameTier;
  tierName: string;
  /** What the check did; null for a card out of the collection. */
  changeName: string | null;
  text: string;
  /** Quyển and chapter the line belongs to. */
  place: string;
};

export type BattleResultView = {
  /** The reward shown; a new one restarts the strike. */
  key: DictationGameReward;
  /** Right words over graded words. */
  right: number;
  total: number;
  /** Stamp over the foe: the damage, or what became of a minion. */
  badge: string | null;
  outcome: 'defeated' | 'hit' | 'fled' | null;
  /** Null when the check earned nothing. */
  xp: string | null;
  /** The check reached a new level, which `xp` then says. */
  levelUp: boolean;
  comboUp: boolean;
  /** The skill this check used up. */
  used: DictationGameSkill | null;
  card: BattleCardView | null;
  /** The line shown when the check left no card. */
  note: string;
  /** The one sentence the live region says. */
  announce: string;
};

export type BattleView = {
  level: number;
  /** `id` picks the portrait; null is Linh Sơn, the end of the journey. */
  foe: { id: string | null; key: string; name: string; boss: boolean };
  meter: {
    percent: number;
    /** Where a boss's bar stood before the hit. */
    ghost: number;
    text: string;
    label: string;
  };
  combo: number;
  rage: number;
  skills: BattleSkillView[];
  armed: DictationGameSkill | null;
  result: BattleResultView | null;
};

type ViewInput = {
  profile: DictationGameProfile;
  play: DictationGamePlay;
  /** The reward of the sentence on screen, or null. */
  reward: DictationGameReward | null;
  armedSkill: DictationGameSkill | null;
};

type Encounter = Pick<BattleView, 'foe' | 'meter'>;

const LINH_SON: Encounter = {
  foe: { id: null, key: 'linh-son', name: 'Linh Sơn', boss: false },
  meter: {
    percent: 100,
    ghost: 100,
    text: `${DICTATION_GAME_JOURNEY_TRIBULATIONS}/${DICTATION_GAME_JOURNEY_TRIBULATIONS}`,
    label: 'Đã tới Linh Sơn',
  },
};

function bossMeter(name: string, hp: number, before = hp): BattleView['meter'] {
  return {
    percent: (hp / DICTATION_GAME_BOSS_HP) * 100,
    ghost: (before / DICTATION_GAME_BOSS_HP) * 100,
    text: `${hp}/${DICTATION_GAME_BOSS_HP}`,
    label: `Máu ${name} ${hp} trên ${DICTATION_GAME_BOSS_HP}`,
  };
}

/** A minion falls to one sentence: its bar is full or empty. */
function minionMeter(
  tribulation: number,
  standing: boolean,
): BattleView['meter'] {
  const sentence =
    ((tribulation - 1) % DICTATION_GAME_TRIBULATIONS_PER_CHAPTER) + 1;
  const of = DICTATION_GAME_TRIBULATIONS_PER_CHAPTER;
  return {
    percent: standing ? 100 : 0,
    ghost: standing ? 100 : 0,
    text: `Kiếp ${sentence}/${of}`,
    label: `Kiếp ${sentence} trên ${of}`,
  };
}

/** The foe the next check will face. */
function ahead(
  profile: DictationGameProfile,
  play: DictationGamePlay,
): Encounter {
  const done = profile.journey.tribulation;
  if (done >= DICTATION_GAME_JOURNEY_TRIBULATIONS) return LINH_SON;
  const next = done + 1;
  const foe = foeForTribulation(next, dictationGameVolumeForProfile(profile));
  const boss = foe.kind === 'boss';
  return {
    foe: { id: foe.id, key: `${foe.id}:${next}`, name: foe.name, boss },
    meter: boss
      ? bossMeter(foe.name, DICTATION_GAME_BOSS_HP - play.bossDamage)
      : minionMeter(next, true),
  };
}

/** The foe the shown check fought, as that check left it. */
function fought(reward: DictationGameReward): Encounter {
  const { battle } = reward;
  if (battle === null) return LINH_SON;
  const { foe, boss, outcome } = battle;
  const tribulation =
    outcome === 'hit' ? reward.tribulation + 1 : reward.tribulation;
  return {
    foe: {
      id: foe.id,
      key: `${foe.id}:${tribulation}`,
      name: foe.name,
      boss: foe.kind === 'boss',
    },
    meter:
      boss !== null
        ? bossMeter(foe.name, boss.hpAfter, boss.hpBefore)
        : minionMeter(tribulation, outcome !== 'defeated'),
  };
}

function skillView(
  id: DictationGameSkill,
  rage: number,
  armed: boolean,
  bossAhead: boolean,
): BattleSkillView {
  const name = BATTLE_SKILL_NAMES[id];
  const cost = DICTATION_GAME_SKILL_COSTS[id];
  const { short, long } = SKILL_EFFECTS[id];
  const chip = (
    state: BattleSkillView['state'],
    note: string,
    spoken: string,
  ) => ({ id, name, state, note, label: `${name}, ${long}: ${spoken}` });

  if (armed) {
    return chip('armed', `Đang bật · ${cost}`, `đang bật, ${cost} nộ`);
  }
  if (id === 'clone' && !bossAhead) {
    return chip('locked', `Chỉ boss · ${cost}`, 'chỉ dùng khi đánh boss');
  }
  return rage < cost
    ? chip('locked', `Cần ${cost} nộ`, `cần ${cost} nộ`)
    : chip('ready', `${short} · ${cost}`, `${cost} nộ`);
}

function cardView(reward: DictationGameReward): BattleCardView | null {
  if (reward.card === null) return null;
  const entry = dictationGameNgoEntryById(reward.card.id);
  if (entry === null) return null;
  return {
    tier: reward.card.tier,
    tierName: BATTLE_TIER_NAMES[reward.card.tier],
    changeName: reward.card.change === 'new' ? 'Thẻ mới' : 'Lên bậc',
    text: entry.ngo.text,
    place: `Quyển ${entry.volume.number} · Chặng ${entry.ngo.chapter}`,
  };
}

/** How many held cards of one quyển stand at each tier. */
export function dictationGameTierCounts(
  play: DictationGamePlay,
  heldNgoIds: readonly string[],
  volumeNumber: number,
): Record<DictationGameTier, number> {
  const counts: Record<DictationGameTier, number> = {
    common: 0,
    rare: 0,
    epic: 0,
  };
  for (const id of heldNgoIds) {
    const entry = dictationGameNgoEntryById(id);
    if (entry?.volume.number === volumeNumber) {
      counts[dictationGameCardTier(play, entry.ngo.id)] += 1;
    }
  }
  return counts;
}

/** A held line of the collection as the large card. */
export function dictationGameNgoCardView(
  id: string,
  tier: DictationGameTier,
): BattleCardView | null {
  const entry = dictationGameNgoEntryById(id);
  if (entry === null) return null;
  const { ngo, volume } = entry;
  return {
    tier,
    tierName: BATTLE_TIER_NAMES[tier],
    changeName: null,
    text: ngo.text,
    place: `Quyển ${volume.number} · Chặng ${ngo.chapter} · Ngộ #${ngo.tribulation}`,
  };
}

function outcomeWords(reward: DictationGameReward): string | null {
  const { battle } = reward;
  if (battle === null) return null;
  if (battle.outcome === 'fled') return `${battle.foe.name} chạy mất`;
  if (battle.outcome === 'defeated') return `hạ ${battle.foe.name}`;
  return `${battle.foe.name} mất ${battle.boss?.damage ?? 0} máu`;
}

function note(reward: DictationGameReward, used: DictationGameSkill | null) {
  const { battle } = reward;
  let line = 'Đã tới Linh Sơn';
  if (battle !== null) {
    if (battle.boss !== null && battle.outcome === 'hit') {
      line = `Boss còn ${battle.boss.hpAfter} máu`;
    } else {
      line =
        battle.outcome === 'fled'
          ? `${battle.foe.name} chạy mất`
          : `Hạ ${battle.foe.name}`;
    }
  }
  return used === 'shield' ? `${line} · giữ combo ×${reward.streak}` : line;
}

function announce(
  reward: DictationGameReward,
  level: number,
  card: BattleCardView | null,
  used: DictationGameSkill | null,
): string {
  const parts = [`Trúng ${reward.words.right}/${reward.words.total} từ`];
  const outcome = outcomeWords(reward);
  if (outcome !== null) parts.push(outcome);
  if (reward.scriptureId !== null) {
    const page = dictationGameScripturePage(reward.scriptureId);
    if (page !== null) parts.push(`mở trang “${page.title}”`);
  }
  if (card !== null) {
    parts.push(
      reward.card?.change === 'new'
        ? `thẻ ${card.tierName} mới`
        : `một thẻ lên bậc ${card.tierName}`,
    );
  }
  if (used !== null) {
    const effect =
      used === 'shield' ? `giữ combo ×${reward.streak}` : SKILL_EFFECTS[used].done;
    parts.push(`${BATTLE_SKILL_NAMES[used]} ${effect}`);
  }
  if (reward.xpDelta > 0) parts.push(`cộng ${reward.xpDelta} XP`);
  if (reward.levelsGained > 0) parts.push(`lên cấp ${level}`);
  return `${parts.join(', ')}.`;
}

function resultView(
  reward: DictationGameReward,
  level: number,
): BattleResultView {
  const used = reward.skill?.used === true ? reward.skill.id : null;
  const card = cardView(reward);
  const outcome = reward.battle?.outcome ?? null;
  const damage = reward.battle?.boss?.damage;
  return {
    key: reward,
    right: reward.words.right,
    total: reward.words.total,
    badge:
      outcome === null
        ? null
        : outcome === 'fled'
          ? 'Chạy!'
          : outcome === 'hit' && damage !== undefined
            ? `−${damage}`
            : BATTLE_DEFEATED_STAMP,
    outcome,
    // A new level takes the place of what was earned.
    xp: reward.levelsGained > 0 ? `Lên cấp ${level}` : xpLabel(reward),
    levelUp: reward.levelsGained > 0,
    comboUp: reward.streak > reward.comboBefore,
    used,
    card,
    note: note(reward, used),
    announce: announce(reward, level, card, used),
  };
}

function xpLabel(reward: DictationGameReward): string | null {
  return reward.xpDelta > 0 ? `+${reward.xpDelta} XP` : null;
}

/** What a check earned, leaving out what it did not earn. */
function gainLine(reward: DictationGameReward): string | null {
  const parts = [
    xpLabel(reward),
    reward.streak > 0 ? `Combo ×${reward.streak}` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function dictationGameBattleView({
  profile,
  play,
  reward,
  armedSkill,
}: ViewInput): BattleView {
  const encounter = reward === null ? ahead(profile, play) : fought(reward);
  const bossAhead = ahead(profile, play).foe.boss;
  return {
    level: profile.level,
    ...encounter,
    combo: profile.streak,
    rage: play.rage,
    skills: SKILL_ORDER.map((id) =>
      skillView(id, play.rage, armedSkill === id, bossAhead),
    ),
    armed: armedSkill,
    result: reward === null ? null : resultView(reward, profile.level),
  };
}

/** The full-screen page a fallen boss leaves. */
export type BattlePageView = {
  heading: string;
  /** The boss of the page's chapter, for the portrait. */
  bossId: string | null;
  bossLine: string | null;
  stamp: string;
  title: string;
  moral: string;
  paragraphs: string[];
  /** What the check that opened it earned, when it is the one shown. */
  gain: string | null;
};

export function dictationGameBattlePage(
  scriptureId: string,
  reward: DictationGameReward | null,
): BattlePageView | null {
  const page = dictationGameScripturePage(scriptureId);
  if (page === null) return null;
  const final = page.kind === 'final';
  const volume = dictationGameVolumeByNumber(page.volume);
  const chapter = final ? volume.chapters.length : page.chapter;
  const boss = volume.bosses.find((entry) => entry.chapter === chapter) ?? null;
  return {
    heading: final ? 'Tới Linh Sơn!' : 'Hạ boss!',
    bossId: boss?.id ?? null,
    bossLine: boss === null ? null : `${boss.name} đã ngã`,
    stamp: final
      ? `Tổng kết · Quyển ${page.volume}`
      : `Chân kinh · Quyển ${page.volume} · Chặng ${chapter}`,
    title: page.title,
    moral: page.moral,
    paragraphs: dictationGameScriptureParagraphs(page.text),
    gain: reward?.scriptureId === scriptureId ? gainLine(reward) : null,
  };
}

/** The one line counting the cards of a quyển in Tàng Kinh Các. */
export function dictationGameCardCountLine({
  opened,
  total,
}: {
  opened: number;
  total: number;
}): string {
  return `Đã có ${opened}/${total} thẻ`;
}
