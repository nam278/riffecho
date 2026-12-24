/**
 * The Tây Du Ký panel above the pinned cards of the side panel (v1.32; battle
 * panel since ticket H2): the chapter with its library and journey buttons,
 * over the shared `components/game/BattlePanel`. Story banners lie over the
 * fight row, so nothing here ever changes height.
 */

import { BookOpenText } from 'lucide-react';
import { useState } from 'react';

import { BattleCardDialog } from '@/components/game/BattleDialogs';
import { BattlePanel } from '@/components/game/BattlePanel';
import { dictationGameBattleView } from '@/components/game/battle-view';
import { useSentenceReward } from '@/components/game/use-beat';
import { Button } from '@/components/ui/button';
import type {
  DictationGamePlay,
  DictationGameProfile,
  DictationGameReward,
  DictationGameSkill,
} from '@/lib/dictation-game';

import { dictationGamePortraitKeyForEntityId } from '../art';
import {
  DICTATION_GAME_JOURNEY_OPEN,
  DICTATION_GAME_LIBRARY_TITLE,
  dictationGameChapterHeading,
  dictationGameChapterLine,
} from '../copy';
import { useDictationGameBanners } from '../hooks/useDictationGameBanners';
import { dictationGameHud } from '../rules';
import { DictationGamePortrait } from './DictationGamePortrait';
import { StoryBanner } from './StoryBanner';

type DictationGameHudProps = {
  profile: DictationGameProfile;
  play: DictationGamePlay;
  /** Last counted reward in this panel session; null before the first check. */
  reward: DictationGameReward | null;
  /** The sentence on screen: a reward is shown only on the one it came from. */
  sentence: string;
  armedSkill: DictationGameSkill | null;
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
  sentence,
  armedSkill,
  onArm,
  onOpenLibrary,
  onOpenJourney,
}: DictationGameHudProps) {
  const shown = useSentenceReward(reward, sentence);
  const view = dictationGameBattleView({
    profile,
    play,
    reward: shown,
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
      className="comic-panel mb-1.5 shrink-0 rounded-lg border-2 border-foreground bg-card px-2 pt-0.5 pb-1.5 font-bold"
      role="group"
    >
      <div className="mb-0.5 flex h-7 items-center gap-1.5 text-[11px] leading-[13px]">
        <p className="min-w-0 flex-1" title={chapterLine}>
          <span className="sr-only">{chapterLine}</span>
          <span aria-hidden="true" className="block">
            <span className="block truncate text-muted-foreground">
              {dictationGameChapterHeading(hud.volumeNumber, hud.chapterNumber)}
            </span>
            <span className="block truncate font-black">{hud.chapterName}</span>
          </span>
        </p>
        <span className="shrink-0 text-muted-foreground tabular-nums">
          {hud.tribulation}/{hud.totalTribulations}
        </span>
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
          className="relative h-6 shrink-0 rounded-sm border-2 px-1.5 text-[11px] font-black after:absolute after:-inset-y-1 after:content-['']"
          onClick={onOpenJourney}
          size="xs"
          type="button"
          variant="outline"
        >
          {DICTATION_GAME_JOURNEY_OPEN}
        </Button>
      </div>

      <BattlePanel
        banner={
          banner.banner !== null ? (
            <StoryBanner banner={banner.banner} key={banner.seq} />
          ) : null
        }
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
      <BattleCardDialog
        card={cardOpen ? (view.result?.card ?? null) : null}
        onClose={() => setCardOpen(false)}
      />
    </div>
  );
}
