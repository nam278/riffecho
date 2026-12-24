/**
 * The listening speed of Luyện and Nghe chép, the first row of each card's
 * Tuỳ chọn in both apps. Only the target size differs: `touch` is the 44pt
 * mobile row, which takes three steps a line on a narrow screen.
 */
import { useId } from 'react';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  nearestPlaybackRate,
  PLAYBACK_RATES,
  type PlaybackRate,
} from '@/lib/playback-rate';
import { cn } from '@/lib/utils';

type RateToggleProps = {
  rate: number;
  onChange: (rate: PlaybackRate) => void;
  disabled?: boolean;
  size?: 'compact' | 'touch';
};

export function RateToggle({
  rate,
  onChange,
  disabled = false,
  size = 'compact',
}: RateToggleProps) {
  const labelId = useId();
  const touch = size === 'touch';
  return (
    <div className="flex flex-col gap-1">
      <p
        className="text-[11px] font-black tracking-[0.08em] uppercase"
        id={labelId}
      >
        Tốc độ nghe
      </p>
      <ToggleGroup
        aria-labelledby={labelId}
        className={cn(
          'comic-shadow-sm grid w-full gap-0.5 rounded-lg border-2 border-foreground bg-card p-0.5',
          touch ? 'grid-cols-3 min-[360px]:grid-cols-6' : 'grid-cols-6',
        )}
        disabled={disabled}
        onValueChange={(values) => {
          // Pressing the current step again leaves no value: the speed stays.
          const next = PLAYBACK_RATES.find(
            (step) => String(step) === values[0],
          );
          if (next !== undefined) onChange(next);
        }}
        value={[String(nearestPlaybackRate(rate))]}
      >
        {PLAYBACK_RATES.map((step) => (
          <ToggleGroupItem
            className={cn(
              'min-w-0 rounded-md px-0 font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground',
              touch ? 'min-h-11 text-[13px]' : 'h-7 text-[11px]',
            )}
            key={step}
            value={String(step)}
          >
            {step}x
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
