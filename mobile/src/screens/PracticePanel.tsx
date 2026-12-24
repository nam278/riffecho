/**
 * One panel above the practice cards (mobile spec §6.4/§6.5): the progress
 * row ("Đã chép" / "Đã luyện") over the Tây Du Ký battle panel shared with the
 * extension (ticket H2). Only what applies renders, and without it there is no
 * panel. While the learner types or a take records, the panel folds to the
 * one row of the fight so the field and its buttons stay above the keyboard.
 * The panel pads its own bottom and the practice-card containers add no top
 * padding, so the stack keeps a uniform 8px rhythm.
 */
import { Captions, Headphones } from 'lucide-react';

import { BattlePanel } from '@riff/components/game/BattlePanel';
import type { BattleView } from '@riff/components/game/battle-view';
import type { DictationGameSkill } from '@riff/lib/dictation-game';

import { dictationGamePortraitKeyForEntityId } from '@/game/art';
import { DictationGamePortrait } from '@/game/DictationGamePortrait';
import { ProgressBar } from '@/screens/ProgressBar';

export type PracticeGame = {
  view: BattleView;
  /** The learner is typing or a take records. */
  compact: boolean;
  onArm: (skill: DictationGameSkill | null) => void;
  onOpenCard: () => void;
};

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
  game: PracticeGame | null;
}) {
  const progressRow =
    progress !== null && progress.total > 0 && game?.compact !== true
      ? progress
      : null;
  if (progressRow === null && game === null) return null;
  const Icon = icon === 'captions' ? Captions : Headphones;
  // The game's rows are sized to the panel's height budget (≤112px, ≤40px
  // folded), so its frame is tighter than a lone progress row's.
  // Băng từ rules the top of a panel 4px thick, so the padding leaves it room.
  const frame =
    game === null
      ? 'px-3 py-2'
      : game.compact
        ? 'px-2 pt-[3px] pb-1'
        : 'px-2 pt-0.5 pb-[3px]';

  return (
    <div className={`shrink-0 px-4 pb-2 ${focus ? 'pt-2' : ''}`}>
      <section className={`comic-panel flex flex-col gap-0.5 ${frame}`}>
        {progressRow !== null ? (
          <div className="flex h-3.5 items-center gap-2">
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            <ProgressBar
              aria-label={`${progressRow.label} ${progressRow.value} trên ${progressRow.total} câu`}
              className="min-w-0 flex-1 gap-0"
              max={100}
              value={Math.round((progressRow.value / progressRow.total) * 100)}
            />
            <span className="shrink-0 font-mono text-[11px] leading-3 font-bold tabular-nums">
              {progressRow.label} {progressRow.value}/{progressRow.total}
            </span>
          </div>
        ) : null}
        {game !== null ? (
          <div aria-label="Hành trình Tây Du Ký" role="group">
            <BattlePanel
              compact={game.compact}
              foe={
                game.view.foe.id !== null ? (
                  <DictationGamePortrait
                    portraitKey={dictationGamePortraitKeyForEntityId(
                      game.view.foe.id,
                    )}
                  />
                ) : null
              }
              hero={<DictationGamePortrait portraitKey="te-thien" />}
              onArm={game.onArm}
              onOpenCard={game.onOpenCard}
              view={game.view}
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}
