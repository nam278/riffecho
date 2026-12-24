/**
 * The cards of one quyển by tier (ticket H3), shared by both Hành trình
 * screens: the tier's mark, name and frame, so it reads without colour. The
 * block is one button into the card collection.
 */

import { ChevronRight } from 'lucide-react';
import type { Ref } from 'react';

import type { DictationGamePlay, DictationGameTier } from '@/lib/dictation-game';
import { cn } from '@/lib/utils';

import { BATTLE_TIER_FRAMES, BATTLE_TIER_MARKS } from './BattlePanel';
import { BATTLE_TIER_NAMES, dictationGameTierCounts } from './battle-view';

const TIERS: readonly DictationGameTier[] = ['common', 'rare', 'epic'];

export function TierCounts({
  label,
  value,
  play,
  heldNgoIds,
  volumeNumber,
  onOpen,
  buttonRef,
}: {
  /** "Thẻ Quyển 1" */
  label: string;
  /** "13/81" */
  value: string;
  play: DictationGamePlay;
  heldNgoIds: readonly string[];
  volumeNumber: number;
  /** Tàng Kinh Các, on the cards of this quyển. */
  onOpen: (volumeNumber: number) => void;
  /** For handing the focus back. */
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const counts = dictationGameTierCounts(play, heldNgoIds, volumeNumber);
  const spoken = TIERS.map(
    (tier) => `${BATTLE_TIER_NAMES[tier]} ${counts[tier]}`,
  ).join(', ');
  return (
    <button
      aria-label={`${label}: ${value}. ${spoken}. Mở Tàng Kinh Các`}
      className="flex min-h-11 w-full flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-foreground/10"
      data-testid="tier-counts"
      onClick={() => onOpen(volumeNumber)}
      ref={buttonRef}
      type="button"
    >
      <span className="flex items-center justify-between gap-2 text-[11px] leading-4 font-black">
        <span>{label}</span>
        <span className="flex items-center gap-0.5 tabular-nums">
          {value}
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
        </span>
      </span>
      {/* The third name is the longest. */}
      <span className="grid grid-cols-[1fr_1fr_1.25fr] gap-1">
        {TIERS.map((tier) => {
          const Mark = BATTLE_TIER_MARKS[tier];
          return (
            // The tints are drawn over the card, as in the grid.
            <span className="flex min-w-0 rounded-md bg-card" key={tier}>
              <span
                className={cn(
                  'flex min-h-7 w-full min-w-0 items-center justify-center gap-1 rounded-md px-0.5 text-[11px] leading-4 font-black text-card-foreground',
                  BATTLE_TIER_FRAMES[tier],
                )}
                data-tier={tier}
              >
                <Mark
                  aria-hidden="true"
                  className={cn(
                    'size-3 shrink-0',
                    tier !== 'common' && 'fill-current',
                  )}
                />
                <span className="whitespace-nowrap tabular-nums">
                  {BATTLE_TIER_NAMES[tier]} {counts[tier]}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </button>
  );
}
