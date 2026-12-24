/**
 * Tây Du Ký HUD above the pinned Nghe chép card (v1.32, issues #120/#121).
 *
 * A compact text strip plus the turn-based battle stage: player left, foe
 * right, VS in the middle. Every name, HP, chapter and reward is real text;
 * only the portraits, stamps, banners and effects are aria-hidden. The reward
 * line is the sole live region. The stage is fixed-height, so attacks and
 * story banners never push the dictation input card.
 */

import { BookOpenText } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  companionsUnlockedAt,
  dictationGameVolumeByNumber,
  type DictationGameCompanion,
  type DictationGameReward,
} from '@/lib/dictation-game';

import { dictationGamePortraitKeyForEntityId } from '../art';
import {
  DICTATION_GAME_JOURNEY_OPEN,
  DICTATION_GAME_LIBRARY_TITLE,
  dictationGameChapterHeading,
  dictationGameChapterLine,
  dictationGameNgoLine,
  dictationGameRewardLine,
} from '../copy';
import {
  useDictationGameBanners,
  type DictationGameBannerController,
} from '../hooks/useDictationGameBanners';
import {
  useDictationGameStage,
  type DictationGameStageController,
} from '../hooks/useDictationGameStage';
import type { DictationGameHudFoe, DictationGameHudModel } from '../rules';
import { DictationGamePortrait } from './DictationGamePortrait';
import { DictationGameStage } from './DictationGameStage';

type DictationGameHudProps = {
  hud: DictationGameHudModel;
  /** Last counted reward in this panel session; null before the first check. */
  reward: DictationGameReward | null;
  /** Opens the read-only Tàng Kinh Các library from the book icon. */
  onOpenLibrary: () => void;
  /** Opens the Hành trình drawer from the map button. */
  onOpenJourney: () => void;
};

export function DictationGameHud({
  hud,
  reward,
  onOpenLibrary,
  onOpenJourney,
}: DictationGameHudProps) {
  const stage = useDictationGameStage(reward);
  const banner = useDictationGameBanners(hud);

  // While the strike plays, the stage holds the encounter that was just
  // resolved; afterwards it returns to the foe the next check will face.
  const battle = stage.battleVisible ? (reward?.battle ?? null) : null;
  const foe: DictationGameHudFoe | null =
    battle !== null
      ? {
          id: battle.foe.id,
          kind: battle.foe.kind,
          name: battle.foe.name,
          hp: battle.boss?.hpAfter ?? null,
        }
      : hud.foe;

  return (
    <DictationGameHudView
      banner={banner}
      companions={companionsUnlockedAt(
        hud.tribulation,
        dictationGameVolumeByNumber(hud.volumeNumber),
      )}
      foe={foe}
      hud={hud}
      onOpenJourney={onOpenJourney}
      onOpenLibrary={onOpenLibrary}
      ngoLine={dictationGameNgoLine(reward)}
      rewardLine={reward !== null ? dictationGameRewardLine(reward) : null}
      stage={stage}
    />
  );
}

type DictationGameHudViewProps = {
  hud: DictationGameHudModel;
  rewardLine: string | null;
  /** New ngộ line under the reward; null on re-checks and old lines. */
  ngoLine: string | null;
  stage: DictationGameStageController;
  banner: DictationGameBannerController;
  foe: DictationGameHudFoe | null;
  companions: readonly DictationGameCompanion[];
  onOpenLibrary: () => void;
  onOpenJourney: () => void;
};

/** Presentational body, split from the hooks so the wiring stays readable. */
function DictationGameHudView({
  hud,
  rewardLine,
  ngoLine,
  stage,
  banner,
  foe,
  companions,
  onOpenLibrary,
  onOpenJourney,
}: DictationGameHudViewProps) {
  const chapterLine = dictationGameChapterLine(
    hud.volumeNumber,
    hud.chapterNumber,
    hud.chapterName,
  );

  return (
    <div
      aria-label="Hành trình Tây Du Ký"
      className="relative mb-1.5 h-[160px] shrink-0 overflow-hidden rounded-lg border-2 border-foreground bg-secondary/50 px-2 py-1 font-bold"
      role="group"
    >
      <p className="flex items-baseline gap-x-2 text-[10px] leading-tight whitespace-nowrap">
        <span className="shrink-0 font-black">Cấp {hud.level}</span>
        <span className="min-w-0 truncate text-muted-foreground">
          {hud.maxLevel ? 'XP tối đa' : `${hud.xp}/${hud.xpToNextLevel} XP`}
        </span>
        <span className="shrink-0">Chuỗi {hud.streak}</span>
        <span
          aria-hidden="true"
          className="ml-auto flex shrink-0 -space-x-1 self-center"
        >
          {companions.map((companion) => (
            <span
              className="h-3.5 w-3.5 overflow-hidden rounded-full border border-foreground bg-background"
              data-companion={companion.id}
              key={companion.id}
            >
              <DictationGamePortrait
                portraitKey={dictationGamePortraitKeyForEntityId(companion.id)}
              />
            </span>
          ))}
        </span>
      </p>

      <div className="flex items-center gap-1 text-[10px] leading-tight">
        <Button
          aria-label={DICTATION_GAME_LIBRARY_TITLE}
          className="relative size-6 shrink-0 rounded-sm bg-card after:absolute after:-inset-1.5 after:content-['']"
          onClick={onOpenLibrary}
          size="icon-xs"
          title={DICTATION_GAME_LIBRARY_TITLE}
          type="button"
          variant="outline"
        >
          <BookOpenText aria-hidden="true" />
        </Button>
        <p className="min-w-0 flex-1" title={chapterLine}>
          <span className="sr-only">{chapterLine}</span>
          <span aria-hidden="true" className="block truncate">
            <span className="block text-[8px] leading-none font-black tracking-widest text-primary uppercase">
              {dictationGameChapterHeading(hud.volumeNumber, hud.chapterNumber)}
            </span>
            <span className="block truncate leading-tight">
              {hud.chapterName}
            </span>
          </span>
        </p>
        <span className="shrink-0 text-muted-foreground">
          {hud.tribulation}/{hud.totalTribulations}
        </span>
        <Button
          aria-label={DICTATION_GAME_JOURNEY_OPEN}
          className="relative h-4 shrink-0 rounded-sm border-2 px-1.5 text-[8px] leading-none font-black after:absolute after:-inset-y-1 after:content-['']"
          onClick={onOpenJourney}
          size="xs"
          title={DICTATION_GAME_JOURNEY_OPEN}
          type="button"
          variant="outline"
        >
          {DICTATION_GAME_JOURNEY_OPEN}
        </Button>
      </div>

      <DictationGameStage
        banner={banner.banner}
        bannerSeq={banner.seq}
        beat={stage.beat}
        complete={hud.complete}
        foe={foe}
        seq={stage.seq}
      />

      <div aria-live="polite" className="mt-0.5 text-[10px] leading-tight">
        {rewardLine !== null ? (
          <p
            className={
              ngoLine !== null
                ? 'line-clamp-1 text-muted-foreground'
                : 'line-clamp-2'
            }
            title={rewardLine}
          >
            {rewardLine}
          </p>
        ) : null}
        {ngoLine !== null ? (
          <p
            className="mt-0.5 line-clamp-2 border-l-2 border-primary pl-1.5 text-[11px] leading-snug font-bold"
            title={ngoLine}
          >
            {ngoLine}
          </p>
        ) : null}
      </div>
    </div>
  );
}
