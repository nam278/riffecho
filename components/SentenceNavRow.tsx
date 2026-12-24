import { ChevronLeft, ChevronRight, SkipForward } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The row on the practice cards of both apps: no border, fill or shadow, so
 * the card's own actions lead. Passed as `className`. The `!` beats the skins'
 * unlayered `shadow-[` / border rules.
 */
export const QUIET_NAV_ROW_CLASS =
  '[&>button]:border-transparent! [&>button]:bg-transparent! [&>button]:shadow-none!';

/**
 * Fills the middle button (Câu sau) of that row: the next step after an
 * answer. The extra `nth-child` beats the quiet rules above.
 */
export const FILLED_NEXT =
  '[&>button:nth-child(2)]:border-foreground! [&>button:nth-child(2)]:bg-primary! [&>button:nth-child(2)]:text-primary-foreground! [&>button:nth-child(2):active]:bg-primary/80!';

export type SentenceNavRowProps = {
  className?: string;
  /** Disables the whole row while a take is recording or playback is busy. */
  disabled?: boolean;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
};

/**
 * Shared Câu trước / Câu sau / Bỏ qua row for Nghe chép and Luyện. Both modes
 * get identical layout, icons and labels; the caller owns the disabled rules.
 */
export function SentenceNavRow({
  className,
  disabled = false,
  nextDisabled = false,
  onNext,
  onPrevious,
  onSkip,
  previousDisabled = false,
}: SentenceNavRowProps) {
  return (
    <div className={cn('grid grid-cols-3 gap-1.5', className)}>
      <Button
        aria-label="Câu trước"
        className="px-1 text-[11px] font-black"
        disabled={disabled || previousDisabled}
        onClick={onPrevious}
        size="sm"
        type="button"
        variant="outline"
      >
        <ChevronLeft aria-hidden="true" />
        Câu trước
      </Button>
      <Button
        aria-label="Câu sau"
        className="px-1 text-[11px] font-black"
        disabled={disabled || nextDisabled}
        onClick={onNext}
        size="sm"
        type="button"
        variant="outline"
      >
        Câu sau
        <ChevronRight aria-hidden="true" />
      </Button>
      <Button
        aria-label="Bỏ qua câu này"
        className="px-1 text-[11px] font-black"
        disabled={disabled}
        onClick={onSkip}
        size="sm"
        type="button"
        variant="outline"
      >
        <SkipForward aria-hidden="true" />
        Bỏ qua
      </Button>
    </div>
  );
}
