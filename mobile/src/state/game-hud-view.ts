/**
 * Pure HUD view-model for the minimal Tây Du Ký game strip (ticket #174,
 * spec §6.5): level/XP/streak/tribulation from the shared profile plus
 * one reward line composed from the last counted check. Content lookups
 * (ngộ text, scripture title) resolve through the profile's volume so
 * Quyển 2/3 lines name correctly; anything missing degrades to a
 * generic phrase instead of breaking the strip.
 */
import {
  chapterNumberForTribulation,
  DICTATION_GAME_JOURNEY_TRIBULATIONS,
  dictationGameVolumeForProfile,
  dictationGameXpForNextLevel,
  type DictationGameProfile,
  type DictationGameReward,
} from '@riff/lib/dictation-game';

export type GameHudView = {
  level: number;
  xp: number;
  xpNext: number;
  xpPercent: number;
  streak: number;
  tribulation: number;
  tribulationTotal: number;
  chapter: number;
  volumeName: string;
  /** One-line summary of the last counted check, or null before the first. */
  rewardLine: string | null;
};

function rewardLine(
  profile: DictationGameProfile,
  reward: DictationGameReward,
): string | null {
  const volume = dictationGameVolumeForProfile(profile);
  const parts: string[] = [];
  if (reward.xpDelta > 0) {
    parts.push(`+${reward.xpDelta} XP`);
  } else if (reward.xpDelta < 0) {
    parts.push(`${reward.xpDelta} XP`);
  }
  if (reward.perfect) {
    parts.push('Hoàn hảo!');
  }
  if (reward.bossDefeated) {
    parts.push('Hạ boss!');
  }
  if (reward.levelsGained > 0) {
    parts.push(`Lên cấp ${profile.level}!`);
  }
  if (reward.ngoId !== null) {
    const ngo = volume.ngos.find((entry) => entry.id === reward.ngoId);
    if (ngo) {
      parts.push(`Ngộ: “${ngo.text}”`);
    }
  }
  if (reward.scriptureId !== null) {
    const page =
      volume.scriptures.find((entry) => entry.id === reward.scriptureId) ??
      (volume.final.id === reward.scriptureId ? volume.final : null);
    parts.push(
      page ? `Mở trang “${page.title}”!` : 'Mở trang chân kinh mới!',
    );
  }
  const line = parts.join(' · ');
  return line === '' ? null : line;
}

export function dictationGameHudView(
  profile: DictationGameProfile,
  reward: DictationGameReward | null,
): GameHudView {
  const xpNext = dictationGameXpForNextLevel(profile.level);
  const volume = dictationGameVolumeForProfile(profile);
  return {
    level: profile.level,
    xp: profile.xp,
    xpNext,
    xpPercent:
      xpNext > 0
        ? Math.min(100, Math.round((profile.xp / xpNext) * 100))
        : 100,
    streak: profile.streak,
    tribulation: profile.journey.tribulation,
    tribulationTotal: DICTATION_GAME_JOURNEY_TRIBULATIONS,
    chapter:
      reward?.chapter ??
      chapterNumberForTribulation(profile.journey.tribulation),
    volumeName: volume.name,
    rewardLine: reward === null ? null : rewardLine(profile, reward),
  };
}
