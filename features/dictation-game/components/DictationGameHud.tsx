/**
 * The one panel above the pinned cards of the side panel (v1.32; battle panel
 * since ticket H2; one frame with the progress row since ticket I1, as mobile
 * spec §6.4/§6.5): the progress row with the library and journey buttons over
 * the shared `components/game/BattlePanel`. Story banners lie over the fight
 * row. While the learner types or a take records it folds to one row; the two
 * buttons stay, so keyboard order never changes.
 */

import { BookOpenText, Map as MapIcon } from 'lucide-react';
import { useId, useState } from 'react';

import { BattleCardDialog } from '@/components/game/BattleDialogs';
import { BattlePanel } from '@/components/game/BattlePanel';
import { dictationGameBattleView } from '@/components/game/battle-view';
import { Button } from '@/components/ui/button';
import { PracticeProgress } from '@/features/session/components/PracticeProgress';
import type { HeaderProgress } from '@/features/session/header-progress';
import type {
  DictationGamePlay,
  DictationGameProfile,
  DictationGameReward,
  DictationGameSkill,
} from '@/lib/dictation-game';
import { cn } from '@/lib/utils';
import {
  DICTATION_GAME_LIBRARY_TITLE,
  dictationGameChapterLine,
} from '@/lib/dictation-game/library';

import { dictationGamePortraitKeyForEntityId } from '../art';
import { DICTATION_GAME_JOURNEY_OPEN } from '../copy';
import { useDictationGameBanners } from '../hooks/useDictationGameBanners';
import { dictationGameHud } from '../rules';
import { DictationGamePortrait } from './DictationGamePortrait';
import { StoryBanner } from './StoryBanner';

type DictationGameHudProps = {
  profile: DictationGameProfile;
  play: DictationGamePlay;
  /** The reward of the check on the sentence on screen; null otherwise. */
  reward: DictationGameReward | null;
  armedSkill: DictationGameSkill | null;
  /** "Đã chép" / "Đã luyện" of this video. */
  progress: HeaderProgress | null;
  /** The learner is typing or a take records. */
  compact?: boolean;
  onArm: (skill: DictationGameSkill | null) => void;
  /** Opens the read-only Tàng Kinh Các library from the book icon. */
  onOpenLibrary: () => void;
  /** Opens the Hành trình drawer from the map button. */
  onOpenJourney: () => void;
};

export function DictationGameHud({
  profile,
  play,
  reward,
  armedSkill,
  progress,
  compact = false,
  onArm,
  onOpenLibrary,
  onOpenJourney,
}: DictationGameHudProps) {
  const chapterId = useId();
  const view = dictationGameBattleView({
    profile,
    play,
    reward,
    armedSkill,
  });
  const hud = dictationGameHud(profile);
  const banner = useDictationGameBanners(hud);
  const [cardOpen, setCardOpen] = useState(false);
  const chapterLine = dictationGameChapterLine(
    hud.volumeNumber,
    hud.chapterNumber,
    hud.chapterName,
  );

  return (
    <div
      aria-label="Hành trình Tây Du Ký"
      className={cn(
        'comic-panel flex shrink-0 rounded-lg border-2 border-foreground bg-card px-2 pt-0.5 pb-1 font-bold',
        // Folded, the buttons sit after the fight; the order in the document
        // stays, and the folded fight has nothing to focus.
        compact ? 'flex-row-reverse items-center gap-1.5' : 'flex-col gap-1',
      )}
      role="group"
    >
      <div className="flex h-6 items-center gap-1.5 text-[11px]">
        {compact ? null : progress !== null && progress.total > 0 ? (
          <PracticeProgress progress={progress} />
        ) : (
          <span className="flex-1" />
        )}
        <Button
          aria-label={DICTATION_GAME_LIBRARY_TITLE}
          className="relative size-6 shrink-0 rounded-sm bg-card after:absolute after:-inset-1 after:content-['']"
          onClick={onOpenLibrary}
          size="icon-xs"
          title={DICTATION_GAME_LIBRARY_TITLE}
          type="button"
          variant="outline"
        >
          <BookOpenText aria-hidden="true" />
        </Button>
        <Button
          aria-describedby={chapterId}
          aria-label={DICTATION_GAME_JOURNEY_OPEN}
          className={cn(
            "relative h-6 shrink-0 rounded-sm border-2 text-[11px] font-black after:absolute after:-inset-y-1 after:content-['']",
            compact ? 'w-6 px-0' : 'px-1.5',
          )}
          onClick={onOpenJourney}
          size="xs"
          title={chapterLine}
          type="button"
          variant="outline"
        >
          {compact ? <MapIcon aria-hidden="true" /> : DICTATION_GAME_JOURNEY_OPEN}
        </Button>
        <span className="sr-only" id={chapterId}>
          {chapterLine} · {hud.tribulation}/{hud.totalTribulations}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <BattlePanel
          banner={
            banner.banner !== null ? (
              <StoryBanner banner={banner.banner} key={banner.seq} />
            ) : null
          }
          compact={compact}
          foe={
            view.foe.id !== null ? (
              <DictationGamePortrait
                portraitKey={dictationGamePortraitKeyForEntityId(view.foe.id)}
              />
            ) : null
          }
          hero={<DictationGamePortrait portraitKey="te-thien" />}
          onArm={onArm}
          onOpenCard={() => setCardOpen(true)}
          view={view}
        />
      </div>
      <BattleCardDialog
        card={cardOpen ? (view.result?.card ?? null) : null}
        onClose={() => setCardOpen(false)}
      />
    </div>
  );
}
