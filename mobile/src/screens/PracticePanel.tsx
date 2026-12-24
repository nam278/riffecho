/**
 * One panel above the practice cards (mobile spec §6.4/§6.5): the progress
 * row ("Đã chép" / "Đã luyện") over the Tây Du Ký row (ticket #174: level,
 * XP, streak, tribulation or the boss's HP, and the last reward line). Only
 * the rows that apply render, and without a row there is no panel. The panel
 * pads its own bottom and the practice-card containers add no top padding, so
 * the stack keeps a uniform 8px rhythm.
 */
import { Captions, Headphones } from 'lucide-react';

import { ProgressBar } from '@/screens/ProgressBar';
import type { GameHudView } from '@/state/game-hud-view';

export function PracticePanel({
  focus,
  icon,
  progress,
  game,
}: {
  /** In focus mode the mode tabs (and their bottom padding) are gone, so
   *  the panel needs its own top padding or it hugs the video. */
  focus: boolean;
  /** Extension header-progress icon: Headphones (Nghe chép) / Captions (Luyện). */
  icon: 'captions' | 'headphones';
  progress: { label: string; total: number; value: number } | null;
  /** Null while the game is off or the mode has no game row. */
  game: GameHudView | null;
}) {
  const progressRow = progress !== null && progress.total > 0 ? progress : null;
  if (progressRow === null && game === null) return null;
  const Icon = icon === 'captions' ? Captions : Headphones;

  return (
    <div className={`shrink-0 px-4 pb-2 ${focus ? 'pt-2' : ''}`}>
      <section className="comic-panel flex flex-col gap-1.5 px-3 py-2">
        {progressRow !== null ? (
          <div className="flex items-center gap-2">
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            <ProgressBar
              aria-label={`${progressRow.label} ${progressRow.value} trên ${progressRow.total} câu`}
              className="min-w-0 flex-1 gap-0"
              max={100}
              value={Math.round((progressRow.value / progressRow.total) * 100)}
            />
            <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums">
              {progressRow.label} {progressRow.value}/{progressRow.total}
            </span>
          </div>
        ) : null}
        {game !== null ? (
          <div
            aria-label="Hành trình Tây Du Ký"
            className={
              progressRow !== null ? 'border-t border-foreground/20 pt-1.5' : undefined
            }
            role="group"
          >
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-sm font-black">
                Cấp {game.level}
              </span>
              <ProgressBar
                aria-label={`Cấp ${game.level}, ${game.xp} trên ${game.xpNext} XP`}
                className="min-w-0 flex-1 gap-0"
                max={100}
                value={game.xpPercent}
              />
              <span className="shrink-0 text-[11px] font-bold text-muted-foreground tabular-nums">
                XP {game.xp}/{game.xpNext} · Chuỗi {game.streak} ·{' '}
                {game.boss !== null
                  ? `Boss ${game.boss.hp}/${game.boss.hpMax}`
                  : `Kiếp ${game.tribulation}/${game.tribulationTotal}`}
              </span>
            </div>
            {/* Always mounted so the first reward is announced. */}
            <p
              aria-live="polite"
              className={
                game.rewardLine !== null
                  ? 'mt-1 text-sm leading-snug font-bold text-primary'
                  : undefined
              }
              role="status"
            >
              {game.rewardLine}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
