/**
 * The chapter banner and boss intro of the side panel (v1.32, issue #121),
 * laid over the fight row of the battle panel. Decoration only: the names it
 * shows are real text in the panel.
 */

import './story-banner.css';
import { dictationGameChapterHeading } from '@/lib/dictation-game/library';
import { dictationGameBossBannerLabel } from '../copy';
import type { DictationGameStoryBanner } from '../story';

export function StoryBanner({ banner }: { banner: DictationGameStoryBanner }) {
  return (
    <div
      aria-hidden="true"
      className="riff-story pointer-events-none absolute -inset-x-0.5 -inset-y-1 z-10 flex items-center justify-center rounded-md border-2 border-foreground bg-secondary px-2 text-center text-secondary-foreground"
    >
      {banner.kind === 'chapter' ? (
        <p className="min-w-0 text-[11px] leading-[13px] font-black">
          <span className="block truncate">
            {dictationGameChapterHeading(
              banner.volumeNumber,
              banner.chapterNumber,
            )}
          </span>
          <span className="block truncate font-display text-base leading-5 tracking-wide">
            {banner.chapterName}
          </span>
        </p>
      ) : (
        <p className="min-w-0 text-[11px] leading-[13px] font-black">
          <span className="block truncate">
            {dictationGameBossBannerLabel(
              banner.volumeNumber,
              banner.chapterNumber,
            )}
          </span>
          <span className="block truncate font-display text-base leading-4">
            {banner.boss.name} · {banner.boss.title}
          </span>
          <span className="block truncate">{banner.boss.taunt}</span>
        </p>
      )}
    </div>
  );
}
