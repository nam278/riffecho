/**
 * Quiz hiểu bài on the shared mobile bottom sheet (mobile spec §6.12):
 * opened from the Xem action row beside Dịch / Giải thích / sleep. The
 * shared QuizPanel runs inside, asking at most 5 viewed sentences for 3
 * questions, grading locally and never storing a result.
 */
import type { RefObject } from 'react';

import { QuizPanel } from '@riff/components/quiz/QuizPanel';
import type { QuizOutcome } from '@riff/lib/quiz';

import { BottomSheet } from '@/app/BottomSheet';

type QuizSheetProps = {
  sentences: readonly string[];
  onAsk: (sentences: string[]) => Promise<QuizOutcome>;
  disabled?: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
};

export function QuizSheet({
  sentences,
  onAsk,
  disabled = false,
  onClose,
  triggerRef,
}: QuizSheetProps) {
  return (
    <BottomSheet
      onClose={onClose}
      returnFocus={() => triggerRef.current}
      title="Quiz hiểu bài"
    >
      {(close) => (
        <div className="mt-1 pb-1">
          <QuizPanel
            disabled={disabled}
            framed={false}
            onAsk={onAsk}
            onClose={close}
            sentences={sentences}
            size="touch"
          />
        </div>
      )}
    </BottomSheet>
  );
}
