/**
 * The cards of one quyển by tier (ticket H3), shared by both Hành trình
 * screens: the tier's mark, name and frame, so it reads without colour.
 */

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
}: {
  /** "Thẻ Quyển 1" */
  label: string;
  /** "13/81" */
  value: string;
  play: DictationGamePlay;
  heldNgoIds: readonly string[];
  volumeNumber: number;
}) {
  const counts = dictationGameTierCounts(play, heldNgoIds, volumeNumber);
  return (
    <div className="flex flex-col gap-1" data-testid="tier-counts">
      <p className="flex items-center justify-between gap-2 text-[11px] leading-4 font-black">
        <span>{label}</span>
        <span className="tabular-nums">{value}</span>
      </p>
      {/* The third name is the longest. */}
      <ul className="grid grid-cols-[1fr_1fr_1.25fr] gap-1">
        {TIERS.map((tier) => {
          const Mark = BATTLE_TIER_MARKS[tier];
          return (
            <li
              className={cn(
                'flex min-h-7 min-w-0 items-center justify-center gap-1 rounded-md px-0.5 text-[11px] leading-4 font-black text-card-foreground',
                BATTLE_TIER_FRAMES[tier],
              )}
              key={tier}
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
            </li>
          );
        })}
      </ul>
    </div>
  );
}
