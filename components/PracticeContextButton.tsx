/**
 * "Tạo context luyện nói" at the end of a Hỏi AI chat, the same in both apps.
 * An empty chat also says what the tap sends, and to whom.
 */
import { MessagesSquare } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { PRACTICE_LABEL, type BtwPractice } from '@/lib/btw-practice';
import { cn } from '@/lib/utils';

export function PracticeContextButton({
  practice,
  providerLabel,
  explain,
  size = 'panel',
  disabled = false,
}: {
  practice: BtwPractice;
  providerLabel: string;
  /** True in an empty chat, where there is room for the words. */
  explain: boolean;
  /** `touch` gives phones a 44pt target. */
  size?: 'panel' | 'touch';
  /** Voice input in progress: no request while the mic is open. */
  disabled?: boolean;
}) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-1 px-2 text-center">
      <Button
        className={cn(
          'h-auto max-w-full py-1 font-black whitespace-normal',
          size === 'touch' ? 'min-h-11 px-3 text-sm' : 'min-h-7 text-xs',
        )}
        disabled={disabled || practice.loading}
        onClick={() => practice.start()}
        size="sm"
        type="button"
        variant="outline"
      >
        <MessagesSquare aria-hidden="true" />
        {practice.loading ? 'Đang tải phụ đề…' : PRACTICE_LABEL}
      </Button>
      {explain ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {practice.video
            ? 'Gửi tiêu đề, kênh, link và trích transcript'
            : 'Gửi một tình huống ngẫu nhiên'}{' '}
          tới {providerLabel}, nhận message để dán vào ChatGPT, Gemini, Claude.
        </p>
      ) : null}
    </div>
  );
}
