/**
 * Thỉnh Kinh card (v1.32, issue #124).
 *
 * Shared by the journey drawer and the final scripture dialog so the 81
 * moment offers **Bắt đầu hành trình mới** wherever the learner lands. The
 * golden wash is decorative and static under reduced motion; the action
 * itself stays in the pure prestige transition and the hook's write chain.
 */

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { dictationGamePrestigeMissingLine } from '@/lib/dictation-game/library';

import '../journey-drawer.css';
import {
  DICTATION_GAME_PRESTIGE_ACTION,
  DICTATION_GAME_PRESTIGE_DESCRIPTION,
  DICTATION_GAME_PRESTIGE_HEADING,
  DICTATION_GAME_PRESTIGE_TITLE,
  dictationGamePrestigeEyebrow,
  dictationGamePrestigeNextLine,
  dictationGamePrestigeSummaryLine,
} from '../copy';
import type { DictationGamePrestigeView } from '../journey';

type PrestigeCardProps = {
  prestige: DictationGamePrestigeView;
  onPrestige: () => void;
};

export function PrestigeCard({ prestige, onPrestige }: PrestigeCardProps) {
  return (
    <section
      aria-label={DICTATION_GAME_PRESTIGE_TITLE}
      className="riff-prestige relative overflow-hidden rounded-md border-2 border-primary px-2 py-2"
    >
      <span aria-hidden="true" className="riff-prestige__sweep" />
      <div className="relative z-10 flex flex-col gap-1">
        <p className="text-[11px] font-black tracking-widest text-primary uppercase">
          {dictationGamePrestigeEyebrow(prestige)}
        </p>
        <p className="comic-title text-lg leading-none">
          {DICTATION_GAME_PRESTIGE_HEADING}
        </p>
        <p className="text-[11px] leading-snug font-bold">
          {dictationGamePrestigeSummaryLine(prestige)}
        </p>
        <p
          className={cn(
            'text-[11px] leading-snug font-bold',
            !prestige.finalStatus.complete && 'text-primary',
          )}
        >
          {dictationGamePrestigeMissingLine(prestige.finalStatus)}
        </p>
        <p className="text-[11px] leading-snug font-bold">
          {dictationGamePrestigeNextLine(prestige)}
        </p>
        <p className="text-[11px] leading-snug text-muted-foreground">
          {DICTATION_GAME_PRESTIGE_DESCRIPTION}
        </p>
        <Button
          className="mt-1 w-full"
          onClick={onPrestige}
          size="sm"
          type="button"
        >
          {DICTATION_GAME_PRESTIGE_ACTION}
        </Button>
      </div>
    </section>
  );
}
