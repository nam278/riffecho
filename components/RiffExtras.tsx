/**
 * Long-riff extras shared by the extension GuidedDrillCard and the mobile
 * DrillCard (P2-6): pronunciation tips, phrase chips for riffs past 10 s,
 * and the 0.75× slow tail of the last 0.6 s. Pure static hints and local
 * range playback; no AI, no score, nothing stored.
 */
import { AudioLines } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Segment } from '@/lib/messages';
import {
  phraseChips,
  pronunciationTips,
  slowTailRange,
} from '@/lib/phrase-chips';

export type RiffExtrasProps = {
  segment: Pick<Segment, 'startMs' | 'endMs' | 'text'>;
  onPlayRange: (startMs: number, endMs: number, rate?: number) => void;
  disabled?: boolean;
  /** Touch surface (mobile) uses 44pt targets; compact stays in the panel. */
  size?: 'compact' | 'touch';
};

export function RiffExtras({
  segment,
  onPlayRange,
  disabled = false,
  size = 'compact',
}: RiffExtrasProps) {
  const touch = size === 'touch';
  const tips = pronunciationTips(segment.text);
  const chips = phraseChips(segment);
  const tail = slowTailRange(segment);
  if (tips.length === 0 && chips.length === 0 && tail === null) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-1" data-riff-extras="">
      {tips.length > 0 ? (
        <p
          className={`leading-snug font-bold text-muted-foreground ${
            touch ? 'text-xs' : 'text-[10px]'
          }`}
        >
          Mẹo phát âm: {tips.join(' ')}
        </p>
      ) : null}
      {chips.length > 1 || tail !== null ? (
        <div className="flex flex-wrap items-center gap-1">
          {chips.map((chip, index) => (
            <Button
              aria-label={`Nghe cụm ${index + 1}: ${chip.text}`}
              className={`max-w-full min-w-0 gap-1 font-black ${
                touch
                  ? 'min-h-11 px-3 text-xs'
                  : 'h-7 px-1.5 text-[10px]'
              }`}
              disabled={disabled}
              key={`${chip.startMs}-${chip.endMs}`}
              onClick={() => onPlayRange(chip.startMs, chip.endMs)}
              type="button"
              variant="outline"
            >
              <AudioLines aria-hidden="true" className="size-3 shrink-0" />
              <span className="truncate">Cụm {index + 1}</span>
            </Button>
          ))}
          {tail !== null ? (
            <Button
              aria-label="Nghe chậm đuôi câu 0,75 lần"
              className={`gap-1 font-black ${
                touch
                  ? 'min-h-11 px-3 text-xs'
                  : 'h-7 px-1.5 text-[10px]'
              }`}
              disabled={disabled}
              onClick={() => onPlayRange(tail.startMs, tail.endMs, tail.rate)}
              type="button"
              variant="outline"
            >
              <AudioLines aria-hidden="true" className="size-3" />
              Đuôi chậm 0.75×
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
