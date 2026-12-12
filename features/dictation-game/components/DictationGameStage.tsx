/**
 * Turn-based battle stage for the Tây Du Ký HUD (v1.32, issue #121).
 *
 * Player left, foe right, VS in the middle. The art layer is `aria-hidden`;
 * the names, level and HP next to it stay real text. Every animation is a
 * CSS one-shot keyed by `seq`, so a new counted check restarts it without a
 * rAF loop. Reduced motion keeps the static stamp, pose and text.
 */

import { cn } from '@/lib/utils';

import '../battle-stage.css';
import { dictationGamePortraitKeyForEntityId } from '../art';
import {
  dictationGameBossBannerLabel,
  dictationGameChapterHeading,
  dictationGameFoeKindLabel,
} from '../copy';
import type { DictationGameHudFoe } from '../rules';
import type { DictationGameStageBeat } from '../stage';
import type { DictationGameStoryBanner } from '../story';
import { DictationGamePortrait } from './DictationGamePortrait';

type DictationGameStageProps = {
  beat: DictationGameStageBeat;
  /** Increments once per counted check so CSS animations restart. */
  seq: number;
  foe: DictationGameHudFoe | null;
  banner: DictationGameStoryBanner | null;
  bannerSeq: number;
  complete: boolean;
};

export function DictationGameStage({
  beat,
  seq,
  foe,
  banner,
  bannerSeq,
  complete,
}: DictationGameStageProps) {
  const hasFoe = !complete && foe !== null;
  const foePortraitKey =
    hasFoe && foe !== null
      ? dictationGamePortraitKeyForEntityId(foe.id)
      : null;
  const playerPose = complete ? 'victory' : beat.playerPose;

  return (
    <div
      className="riff-battle relative mt-0.5 min-h-[56px]"
      data-turn={beat.turn}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
        <div className="min-w-0">
          <div aria-hidden="true" className="flex justify-start">
            <div
              className="riff-battle__actor"
              data-pose={playerPose}
              data-side="player"
              key={`player-${seq}`}
            >
              <div className="riff-battle__portrait h-9 w-9 overflow-hidden rounded-full border-2 border-foreground bg-background">
                <DictationGamePortrait portraitKey="te-thien" />
              </div>
              {beat.playerHit ? (
                <span className="riff-battle__flash riff-battle__flash--player" />
              ) : null}
            </div>
          </div>
          <p className="mt-0.5 truncate text-[9px] leading-tight font-black">
            Tề Thiên
          </p>
          <p className="truncate text-[9px] leading-tight text-muted-foreground">
            Khỉ đá
          </p>
        </div>

        <div
          aria-hidden="true"
          className="riff-battle__vs -translate-y-1.5 font-display text-lg leading-none"
        >
          VS
        </div>

        <div className="min-w-0 text-right">
          <div aria-hidden="true" className="flex justify-end">
            {hasFoe && foe !== null && foePortraitKey !== null ? (
              <div
                className="riff-battle__actor"
                data-pose={beat.foePose}
                data-side="foe"
                key={`foe-${seq}`}
              >
                <div className="riff-battle__portrait h-9 w-9 overflow-hidden rounded-full border-2 border-foreground bg-background">
                  <DictationGamePortrait portraitKey={foePortraitKey} />
                </div>
                {beat.foeHit ? (
                  <span className="riff-battle__flash riff-battle__flash--foe" />
                ) : null}
              </div>
            ) : (
              <LinhSonSeal />
            )}
          </div>
          <p className="mt-0.5 truncate text-[9px] leading-tight font-black">
            {hasFoe && foe !== null ? foe.name : 'Linh Sơn'}
          </p>
          <p className="truncate text-[9px] leading-tight text-muted-foreground">
            {hasFoe && foe !== null
              ? [
                  dictationGameFoeKindLabel(foe.kind),
                  foe.hp !== null ? `HP ${foe.hp}` : null,
                ]
                  .filter((part) => part !== null)
                  .join(' · ')
              : 'Đã tới đích'}
          </p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        key={`fx-${seq}`}
      >
        {beat.turn === 'player' ? <SpeedLines /> : null}
        {beat.turn === 'player' || beat.turn === 'foe' ? (
          <span
            className={cn(
              'riff-battle__impact',
              beat.turn === 'foe'
                ? 'riff-battle__impact--player'
                : 'riff-battle__impact--foe',
            )}
          />
        ) : null}
        {beat.damageText !== null ? (
          <span
            className={cn(
              'riff-battle__damage absolute font-display',
              beat.damageTarget === 'player'
                ? 'top-2 left-9 text-primary'
                : 'top-2 right-9 text-primary',
            )}
          >
            {beat.damageText}
          </span>
        ) : null}
        {beat.stamp !== null ? (
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
            <span
              className={cn(
                'riff-battle__stamp block font-display',
                beat.bossDefeated && 'riff-battle__stamp--defeat',
              )}
            >
              {beat.stamp}
            </span>
          </span>
        ) : null}
      </div>

      {banner !== null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
          key={`banner-${bannerSeq}`}
        >
          <StoryBanner banner={banner} />
        </div>
      ) : null}
    </div>
  );
}

function StoryBanner({ banner }: { banner: DictationGameStoryBanner }) {
  if (banner.kind === 'chapter') {
    return (
      <div className="riff-battle__banner max-w-[95%] rounded-md border-2 border-foreground bg-secondary px-2 py-1 text-center text-secondary-foreground shadow-[2px_2px_0_var(--foreground)]">
        <p className="truncate text-[8px] leading-none font-black tracking-widest text-primary uppercase">
          {dictationGameChapterHeading(
            banner.volumeNumber,
            banner.chapterNumber,
          )}
        </p>
        <p className="truncate font-display text-sm leading-tight tracking-wide">
          {banner.chapterName}
        </p>
      </div>
    );
  }

  return (
    <div className="riff-battle__banner max-w-[96%] rounded-md border-2 border-foreground bg-card px-2 py-1 text-center shadow-[2px_2px_0_var(--foreground)]">
      <p className="truncate text-[8px] leading-none font-black tracking-widest text-primary uppercase">
        {dictationGameBossBannerLabel(banner.volumeNumber, banner.chapterNumber)}
      </p>
      <p className="truncate font-display text-base leading-none">
        {banner.boss.name}
      </p>
      <p className="truncate text-[9px] leading-tight font-black">
        {banner.boss.title}
      </p>
      <p className="line-clamp-2 text-[8px] leading-tight text-muted-foreground">
        {banner.boss.taunt}
      </p>
    </div>
  );
}

function SpeedLines() {
  return (
    <div className="riff-battle__speed-lines absolute top-2 left-8">
      <span className="riff-battle__speed" style={{ top: 0, width: 20 }} />
      <span className="riff-battle__speed" style={{ top: 7, width: 27 }} />
      <span className="riff-battle__speed" style={{ top: 14, width: 16 }} />
      <span className="riff-battle__speed" style={{ top: 21, width: 23 }} />
    </div>
  );
}

function LinhSonSeal() {
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-foreground bg-secondary text-secondary-foreground">
      <svg
        aria-hidden="true"
        className="h-6 w-6"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        viewBox="0 0 24 24"
      >
        <path d="M7 5h10a2.5 2.5 0 0 1 0 5h-8a2.5 2.5 0 0 0 0 5h9a2.5 2.5 0 0 1 0 5H7" />
        <path d="M7 5v15" />
      </svg>
    </div>
  );
}
