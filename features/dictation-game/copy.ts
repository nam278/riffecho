/**
 * Vietnamese copy for the Tây Du Ký game layer (v1.32, issues #118/#120).
 *
 * Pure helpers so Vitest can pin the settings row and the HUD reward line
 * without rendering React. Content for ngộ/scriptures lives in #122, not here.
 */

import type {
  DictationGameFoe,
  DictationGameReward,
} from '@/lib/dictation-game';

export const DICTATION_GAME_SETTINGS_LABEL = 'Game Nghe chép';
export const DICTATION_GAME_SETTINGS_HINT =
  'Mỗi câu chép xong là một kiếp nạn trên hành trình Tây Du Ký: XP, cấp, chuỗi và boss mỗi 9 kiếp nạn. Tắt để ẩn HUD và ngừng tính; hồ sơ game vẫn giữ trên máy.';

/** Short foe kind for the HUD line. */
export function dictationGameFoeKindLabel(
  kind: DictationGameFoe['kind'],
): string {
  return kind === 'boss' ? 'Boss' : 'Tiểu yêu';
}

/**
 * One counted check, written as one reward line: XP delta, perfect marker,
 * the blow (damage/HP), the outcome and a level-up marker when one happened.
 */
export function dictationGameRewardLine(reward: DictationGameReward): string {
  const parts = [`${reward.xpDelta > 0 ? '+' : ''}${reward.xpDelta} XP`];
  if (reward.perfect) {
    parts.push('Hoàn hảo');
  }
  if (reward.battle !== null) {
    const { battle } = reward;
    parts.push(`đòn ${battle.damage}/${battle.hp}`);
    if (reward.bossDefeated) {
      parts.push(`Hạ gục ${battle.foe.name}!`);
    } else if (battle.foe.kind === 'boss' && reward.xpDelta === 0) {
      parts.push(`${battle.foe.name} cầm hoà`);
    } else if (battle.foe.kind === 'boss') {
      parts.push(`${battle.foe.name} phản đòn`);
    } else if (battle.defeated) {
      parts.push(`${battle.foe.name} gục`);
    } else {
      parts.push(`${battle.foe.name} còn sống`);
    }
  }
  if (reward.levelsGained > 0) {
    parts.push('lên cấp!');
  }
  return parts.join(' · ');
}
