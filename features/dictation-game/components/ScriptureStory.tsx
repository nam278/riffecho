/**
 * Scripture story body: the page's paragraphs on dashed paper, closed by the
 * one-line tâm pháp. Shared by the reward dialog and the Tàng Kinh Các reader
 * so both read the same story the same way. Pure presentation.
 */

import { dictationGameScriptureParagraphs } from '@/lib/dictation-game';
import { DICTATION_GAME_SCRIPTURE_MORAL_LABEL } from '@/lib/dictation-game/library';

type ScriptureStoryProps = {
  text: string;
  moral: string;
};

export function ScriptureStory({ text, moral }: ScriptureStoryProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 text-sm leading-relaxed font-medium">
        {dictationGameScriptureParagraphs(text).map((paragraph, index) => (
          <p key={index}>{paragraph}</p>
        ))}
      </div>
      <div className="rounded-md border-l-4 border-primary bg-secondary/50 px-3 py-2">
        <p className="text-[11px] font-black tracking-widest text-primary uppercase">
          {DICTATION_GAME_SCRIPTURE_MORAL_LABEL}
        </p>
        <p className="mt-0.5 text-sm leading-snug font-bold">{moral}</p>
      </div>
    </div>
  );
}
