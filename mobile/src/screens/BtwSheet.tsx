/**
 * Hỏi AI sheet (#184, mobile spec §6.8): mobile adaptation of the
 * extension's `BtwDialog` (narrow drawer body) on the shared
 * bottom-sheet pattern — drag handle, backdrop close, Escape
 * dismisses, focus returns to the trigger. Closing the sheet never
 * aborts an in-flight answer (the hook lives in the Player, like the
 * extension panel); Stop/New chat/video-leave do. Mobile deltas:
 * ≥44pt controls and a `text-base` composer so iOS does not
 * auto-zoom on focus. Chat lives in Player memory only.
 */
import { useEffect, useRef, type RefObject } from 'react';

import {
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Textarea } from '@riff/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@riff/components/ui/toggle-group';
import { cn } from '@/lib/utils';

import { useBackDismiss } from '@/app/use-back';
import {
  BTW_HISTORY_MAX_MESSAGES,
  BTW_QUESTION_MAX_LENGTH,
  btwFailureCopy,
  type BtwContext,
} from '@/state/btw';
import type {
  BtwChatMessage,
  BtwConversation,
} from '@/state/use-btw-chat';

type BtwSheetProps = {
  conversation: BtwConversation;
  canRiff: boolean;
  canVideo: boolean;
  providerLabel: string;
  triggerRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onDraftChange: (draft: string) => void;
  onContextChange: (context: BtwContext) => void;
  onSend: () => void;
  onStop: () => void;
  onNewChat: () => void;
  /** Home quick chat (#184 follow-up): no video context picker. */
  showContext?: boolean;
  description?: string;
  emptyHint?: string;
  placeholder?: string;
  footerNote?: string;
};

const CONTEXT_LABELS: Record<BtwContext, string> = {
  none: 'Không',
  riff: 'Câu này',
  video: 'Cả video',
};

const CONTEXT_HINTS: Record<BtwContext, string> = {
  none: 'Chỉ gửi câu hỏi; các lượt sau gửi kèm lịch sử chat.',
  riff: 'Gửi thêm tiêu đề video và câu đang học, kèm mốc thời gian.',
  video:
    'Gửi thêm tiêu đề và toàn bộ transcript; video dài có thể được rút gọn.',
};

const BTW_DESCRIPTION =
  'Hỏi nối tiếp theo video. Chat chỉ nằm trong phiên app và giữ riêng cho từng video.';

function ChatBubble({ message }: { message: BtwChatMessage }) {
  const user = message.role === 'user';
  return (
    <div className={cn('flex', user ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-lg border-2 px-2.5 py-1.5 text-sm leading-relaxed whitespace-pre-wrap',
          user
            ? 'border-foreground bg-primary text-primary-foreground'
            : 'border-foreground/20 bg-card text-card-foreground',
        )}
      >
        {message.content}
      </div>
    </div>
  );
}

export function BtwSheet({
  conversation,
  canRiff,
  canVideo,
  providerLabel,
  triggerRef,
  onClose,
  onDraftChange,
  onContextChange,
  onSend,
  onStop,
  onNewChat,
  showContext = true,
  description = BTW_DESCRIPTION,
  emptyHint = 'Hỏi nối tiếp về video hoặc câu đang học. Chat chỉ nằm trong phiên app.',
  placeholder,
  footerNote,
}: BtwSheetProps) {
  const loading = conversation.status === 'loading';
  const lastMessage =
    conversation.messages[conversation.messages.length - 1] ?? null;
  const liveText = loading
    ? 'Đang trả lời…'
    : lastMessage?.role === 'assistant'
      ? lastMessage.content
      : '';
  const selectedContext: BtwContext = conversation.locked
    ? conversation.context
    : (conversation.context === 'riff' && !canRiff) ||
        (conversation.context === 'video' && !canVideo)
      ? 'none'
      : conversation.context;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useBackDismiss(true, onClose);

  // Mount-only: focus the composer; Escape dismisses; focus returns
  // to the Hỏi AI trigger on close.
  useEffect(() => {
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      triggerRef.current?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node === null) return;
    node.scrollTop = node.scrollHeight;
  }, [conversation.failure, conversation.messages, conversation.status]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    event.preventDefault();
    if (conversation.draft.trim().length > 0 && !loading) {
      onSend();
    }
  };

  return (
    <div
      aria-labelledby="btw-sheet-title"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center"
      role="dialog"
    >
      <button
        aria-hidden="true"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div className="relative flex max-h-[85dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-foreground/30"
        />
        <button
          aria-label="Đóng"
          className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>

        <div className="flex shrink-0 items-start justify-between gap-2 pr-12">
          <div className="flex flex-col gap-1">
            <p
              className="comic-title text-2xl leading-none"
              id="btw-sheet-title"
            >
              Hỏi AI
            </p>
            <p className="text-sm leading-snug">{description}</p>
          </div>
          {conversation.locked ? (
            <Button
              aria-label="Cuộc trò chuyện mới"
              className="min-h-11 min-w-11 shrink-0"
              onClick={onNewChat}
              size="icon"
              type="button"
              variant="ghost"
            >
              <RotateCcw aria-hidden="true" className="size-5" />
            </Button>
          ) : null}
        </div>

        <div
          aria-label="Cuộc trò chuyện"
          className="mt-3 flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto rounded-lg border-2 border-foreground/20 bg-muted/20 p-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          ref={scrollRef}
          role="region"
          tabIndex={0}
        >
          {conversation.messages.length === 0 &&
          !loading &&
          conversation.failure === null ? (
            <div className="flex min-h-20 flex-col items-center justify-center gap-1 px-4 text-center">
              <Sparkles
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <p className="text-xs font-bold text-muted-foreground">
                {emptyHint}
              </p>
            </div>
          ) : null}

          {conversation.messages.map((message) => (
            <ChatBubble key={message.id} message={message} />
          ))}

          {loading ? (
            <div className="flex justify-start">
              <div className="flex max-w-[85%] items-center gap-2 rounded-lg border-2 border-foreground/20 bg-card px-2.5 py-1.5 text-sm font-bold text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                Đang trả lời…
              </div>
            </div>
          ) : null}

          {conversation.failure !== null ? (
            <div
              className="flex flex-col items-start gap-1.5 rounded-lg border-2 border-destructive/40 bg-destructive/10 p-2"
              role="alert"
            >
              <p className="text-xs leading-snug font-bold text-destructive">
                {btwFailureCopy(conversation.failure, providerLabel)}
              </p>
              <Button
                className="min-h-11 px-3 text-sm"
                onClick={onSend}
                type="button"
                variant="outline"
              >
                Thử lại
              </Button>
            </div>
          ) : null}
        </div>

        <p aria-live="polite" className="sr-only">
          {liveText}
        </p>

        {!showContext ? null : conversation.locked ? (
          <div className="mt-3 flex shrink-0 items-center gap-2 rounded-md border-2 border-foreground/20 bg-muted/40 px-2 py-2">
            <span className="text-[11px] leading-snug font-bold text-muted-foreground">
              Ngữ cảnh: {CONTEXT_LABELS[conversation.context]} · đã khoá
              cho cuộc chat này
            </span>
          </div>
        ) : (
          <div className="mt-3 flex shrink-0 flex-col gap-1.5">
            <span className="text-[11px] font-black tracking-[0.08em] text-muted-foreground uppercase">
              Ngữ cảnh
            </span>
            <ToggleGroup
              aria-label="Ngữ cảnh cho AI"
              className="comic-shadow-sm w-full rounded-lg border-2 border-foreground bg-card p-0.5"
              onValueChange={(values) => {
                const next = values[0];
                if (next === 'none' || next === 'riff' || next === 'video') {
                  onContextChange(next);
                }
              }}
              value={[selectedContext]}
            >
              <ToggleGroupItem
                className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                disabled={loading}
                value="none"
              >
                Không
              </ToggleGroupItem>
              <ToggleGroupItem
                className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                disabled={loading || !canRiff}
                value="riff"
              >
                Câu này
              </ToggleGroupItem>
              <ToggleGroupItem
                className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
                disabled={loading || !canVideo}
                value="video"
              >
                Cả video
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-[10px] leading-snug font-bold text-muted-foreground">
              {CONTEXT_HINTS[selectedContext]}
            </p>
          </div>
        )}

        <div className="mt-3 flex shrink-0 items-end gap-1.5">
          <Textarea
            aria-label="Câu hỏi"
            className="max-h-40 min-h-11 flex-1 resize-none border-2 border-foreground text-base font-bold"
            disabled={loading}
            maxLength={BTW_QUESTION_MAX_LENGTH}
            onChange={(event) => onDraftChange(event.target.value)}
            onFocus={(event) =>
              event.currentTarget.scrollIntoView({ block: 'nearest' })
            }
            onKeyDown={handleKeyDown}
            placeholder={
              placeholder ??
              (conversation.messages.length === 0
                ? 'Hỏi về video hoặc câu đang học…'
                : 'Hỏi tiếp…')
            }
            ref={inputRef}
            spellCheck={false}
            value={conversation.draft}
          />
          {loading ? (
            <Button
              aria-label="Dừng trả lời"
              className="min-h-11 min-w-11 shrink-0"
              onClick={onStop}
              size="icon"
              type="button"
              variant="outline"
            >
              <Square aria-hidden="true" className="size-5" />
            </Button>
          ) : (
            <Button
              aria-label="Gửi câu hỏi"
              className="min-h-11 min-w-11 shrink-0"
              disabled={conversation.draft.trim().length === 0}
              onClick={onSend}
              size="icon"
              type="button"
            >
              <Send aria-hidden="true" className="size-5" />
            </Button>
          )}
        </div>

        <p className="mt-2 shrink-0 text-[10px] leading-snug font-bold text-muted-foreground">
          {footerNote ??
            `Chỉ gửi câu hỏi + ngữ cảnh đã chọn tới ${providerLabel}. Chat chỉ trong phiên app · giữ ${BTW_HISTORY_MAX_MESSAGES / 2} lượt gần nhất.`}
        </p>
      </div>
    </div>
  );
}
