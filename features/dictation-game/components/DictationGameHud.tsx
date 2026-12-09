/**
 * Compact Tây Du Ký text HUD above the pinned Nghe chép card (v1.32, issue
 * #120). Text-only placeholder: the battle stage and animation are #121 and
 * the scripture library is #122. Every value is text, never conveyed by
 * motion or colour alone; the reward line is the only live region.
 */

import type { DictationGameReward } from '@/lib/dictation-game';

import {
  dictationGameFoeKindLabel,
  dictationGameRewardLine,
} from '../copy';
import type { DictationGameHudModel } from '../rules';

type DictationGameHudProps = {
  hud: DictationGameHudModel;
  /** Last counted reward in this panel session; null before the first check. */
  reward: DictationGameReward | null;
};

export function DictationGameHud({ hud, reward }: DictationGameHudProps) {
  const rewardLine = reward !== null ? dictationGameRewardLine(reward) : null;

  return (
    <div
      aria-label="Hành trình Tây Du Ký"
      className="mb-1.5 shrink-0 rounded-lg border-2 border-foreground bg-secondary/50 px-2 py-1 font-bold"
      role="group"
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-[10px] leading-tight">
        <span className="font-black">Tề Thiên · Cấp {hud.level}</span>
        <span className="text-muted-foreground">
          {hud.maxLevel ? 'XP tối đa' : `${hud.xp}/${hud.xpToNextLevel} XP`}
        </span>
        <span>Chuỗi {hud.streak}</span>
      </p>

      <p className="text-[10px] leading-tight">
        Chặng {hud.chapterNumber} · {hud.chapterName} · Kiếp nạn{' '}
        {hud.tribulation}/{hud.totalTribulations}
      </p>

      {hud.complete ? (
        <p className="text-[10px] leading-tight">
          Đã tới Linh Sơn — hành trình đủ {hud.totalTribulations} kiếp nạn.
        </p>
      ) : hud.foe !== null ? (
        <p className="text-[10px] leading-tight">
          {dictationGameFoeKindLabel(hud.foe.kind)} {hud.foe.name}
          {hud.foe.hp !== null ? ` · HP ${hud.foe.hp}` : null}
        </p>
      ) : null}

      {rewardLine !== null ? (
        <p aria-live="polite" className="line-clamp-2 text-[10px] leading-tight">
          {rewardLine}
        </p>
      ) : null}
    </div>
  );
}
