/** One Hỏi AI message and its copy button, the same in both apps. */
import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { copyText } from './copy-text';

const SHOWN_MS = 1500;

const CUT_NOTE =
  'Chưa đầy đủ: nhà cung cấp cắt câu trả lời giữa chừng. Nhắn “ngắn hơn” để có bản trọn vẹn.';

type CopyState = 'idle' | 'copied' | 'failed';

const STATE_TEXT: Record<CopyState, string> = {
  idle: '',
  copied: 'Đã chép',
  failed: 'Không chép được',
};

/** Only the last copy of the whole chat shows its result. */
let latestCopy = 0;
let clearPrevious: (() => void) | null = null;

type ChatBubbleProps = {
  role: 'user' | 'assistant';
  content: string;
  /** The provider stopped this answer early; said beside it, never copied. */
  cut?: boolean;
  /** `touch` gives phones a 44pt target. */
  size?: 'panel' | 'touch';
};

export function ChatBubble({
  role,
  content,
  cut = false,
  size = 'panel',
}: ChatBubbleProps) {
  const user = role === 'user';
  const touch = size === 'touch';
  const [state, setState] = useState<CopyState>('idle');
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(true);
  const clear = useRef(() => {
    window.clearTimeout(timer.current);
    setState('idle');
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  const copy = async (button: HTMLElement) => {
    const turn = ++latestCopy;
    clearPrevious?.();
    clearPrevious = clear.current;
    const copied = await copyText(content, button);
    if (turn !== latestCopy || !mounted.current) return;
    setState(copied ? 'copied' : 'failed');
    timer.current = window.setTimeout(clear.current, SHOWN_MS);
  };

  const Icon = state === 'copied' ? Check : Copy;

  // `relative` keeps the absolute status below inside the scrolling chat.
  return (
    <div
      className={cn(
        'relative flex flex-col',
        user ? 'items-end' : 'items-start',
      )}
    >
      <div
        className={cn(
          'max-w-[85%] rounded-lg border-2 px-2.5 py-1.5 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap',
          user
            ? 'border-foreground bg-primary text-primary-foreground'
            : 'border-foreground/20 bg-card text-card-foreground',
        )}
      >
        {content}
      </div>
      {cut ? (
        <p className="max-w-[85%] pt-0.5 text-[11px] leading-snug font-bold text-muted-foreground">
          {CUT_NOTE}
        </p>
      ) : null}
      <Button
        aria-label={user ? 'Chép câu hỏi' : 'Chép câu trả lời'}
        className={cn(
          'font-bold text-muted-foreground',
          // The negative margins give back the row gap around the target.
          touch ? '-mt-1.5 -mb-2 min-h-11 min-w-11 px-2' : 'mt-0.5 min-w-6 px-1.5',
          state === 'failed' && 'text-destructive',
        )}
        // A finger resting on it is not pulling a bottom sheet down.
        data-no-sheet-drag=""
        onClick={(event) => void copy(event.currentTarget)}
        size="xs"
        type="button"
        variant="ghost"
      >
        <Icon aria-hidden="true" className={touch ? 'size-4' : 'size-3.5'} />
        {STATE_TEXT[state]}
      </Button>
      <span className="sr-only" role="status">
        {STATE_TEXT[state]}
      </span>
    </div>
  );
}
