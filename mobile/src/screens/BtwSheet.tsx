/**
 * Hỏi AI sheet (#184, mobile spec §6.8): mobile adaptation of the
 * extension's `BtwDialog` (narrow drawer body) on the shared bottom
 * sheet, the composer in its footer. Closing the sheet never
 * aborts an in-flight answer (the hook lives in the Player, like the
 * extension panel); Stop/New chat/video-leave do. Mobile deltas:
 * ≥44pt controls and a `text-base` composer so iOS does not
 * auto-zoom on focus. Chat lives in Player memory only.
 */
import { useEffect, useRef, type RefObject } from 'react';

import {
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
} from 'lucide-react';

import { ChatBubble } from '@riff/components/ChatBubble';
import { PracticeContextButton } from '@riff/components/PracticeContextButton';
import { Button } from '@riff/components/ui/button';
import { Textarea } from '@riff/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@riff/components/ui/toggle-group';
import { btwDisclosure } from '@/lib/btw-practice';
import type { BtwVoiceView } from '@/lib/btw-voice';
import { cn } from '@/lib/utils';

import { BottomSheet } from '@/app/BottomSheet';
import { useShortBody } from '@/app/use-short-body';
import {
  BTW_QUESTION_MAX_LENGTH,
  btwFailureCopy,
  type BtwContext,
} from '@/state/btw';
import type { BtwSheetConversation } from '@/state/use-btw-chat';

type BtwSheetProps = {
  conversation: BtwSheetConversation;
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
  /** Voice input using the same Máy nghe engine as Luyện. */
  voice?: BtwVoiceView;
  /** Home quick chat (#184 follow-up): no video context picker. */
  showContext?: boolean;
  description?: string;
  emptyHint?: string;
  placeholder?: string;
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
  voice,
  showContext = true,
  description = BTW_DESCRIPTION,
  emptyHint = 'Hỏi nối tiếp về video hoặc câu đang học. Chat chỉ nằm trong phiên app.',
  placeholder,
}: BtwSheetProps) {
  const loading = conversation.status === 'loading';
  const voiceActive = voice?.active ?? false;
  const voiceDisabled =
    voice === undefined ||
    loading ||
    !voice.ready ||
    (!voice.active && !voice.supported) ||
    voice.requesting ||
    voice.stopping;
  const handleClose = () => {
    voice?.cancel();
    onClose();
  };
  const handleNewChat = () => {
    voice?.cancel();
    onNewChat();
  };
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

  const { practice, failedPractice } = conversation;
  const retry = () =>
    failedPractice === null ? onSend() : practice.start(failedPractice);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Short of space, the whole middle scrolls and the chat has no box.
  const short = useShortBody(scrollRef);

  useEffect(() => {
    const node = scrollRef.current;
    if (node === null) return;
    if (!short) {
      node.scrollTop = node.scrollHeight;
      return;
    }
    // An empty chat starts at the top; else show the newest of it, which
    // the practice button follows.
    const body = node.parentElement;
    if (body === null) return;
    if (conversation.messages.length === 0 && conversation.failure === null) {
      return;
    }
    const newest =
      conversation.status === 'loading'
        ? node.lastElementChild
        : node.lastElementChild?.previousElementSibling;
    if (!newest) return;
    body.scrollTop +=
      newest.getBoundingClientRect().bottom -
      body.getBoundingClientRect().bottom;
  }, [conversation.failure, conversation.messages, conversation.status, short]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    event.preventDefault();
    if (voiceActive) {
      return;
    }
    if (conversation.draft.trim().length > 0 && !loading) {
      onSend();
    }
  };

  const note = (
    <p className="mt-2 shrink-0 text-[10px] leading-snug font-bold text-muted-foreground">
      {btwDisclosure(providerLabel, conversation.practice.video)}
    </p>
  );

  return (
    <BottomSheet
      action={
        conversation.locked ? (
          <Button
            aria-label="Cuộc trò chuyện mới"
            className="min-h-11 min-w-11 shrink-0"
            onClick={handleNewChat}
            size="icon"
            type="button"
            variant="ghost"
          >
            <RotateCcw aria-hidden="true" className="size-5" />
          </Button>
        ) : null
      }
      bodyClassName="flex flex-col"
      footerClassName="border-t-2 border-foreground/20 pt-2"
      footer={
        <>
          <div className="flex items-end gap-1.5">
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
              readOnly={voiceActive}
              ref={inputRef}
              spellCheck={false}
              value={conversation.draft}
            />
            {voice !== undefined ? (
              <Button
                aria-label={
                  voice.requesting
                    ? 'Đang xin quyền micro'
                    : voice.stopping
                      ? 'Đang chốt câu nói'
                      : voice.active
                        ? 'Dừng nói'
                        : 'Nói câu hỏi'
                }
                aria-pressed={voice.active}
                className="min-h-11 min-w-11 shrink-0"
                disabled={voiceDisabled}
                onClick={voice.active ? voice.stop : voice.start}
                size="icon"
                type="button"
                variant={voice.active ? 'destructive' : 'outline'}
              >
                {voice.requesting || voice.stopping ? (
                  <Loader2 aria-hidden="true" className="size-5 animate-spin" />
                ) : voice.active ? (
                  <Square aria-hidden="true" className="size-5" />
                ) : (
                  <Mic aria-hidden="true" className="size-5" />
                )}
              </Button>
            ) : null}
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
                disabled={
                  voiceActive || conversation.draft.trim().length === 0
                }
                onClick={onSend}
                size="icon"
                type="button"
              >
                <Send aria-hidden="true" className="size-5" />
              </Button>
            )}
          </div>

          {voice?.error ? (
            <p
              className="mt-1.5 shrink-0 text-[11px] leading-snug font-bold text-destructive"
              role="alert"
            >
              {voice.error}
            </p>
          ) : null}
          {voice?.statusLine ? (
            <p
              className="mt-1.5 shrink-0 text-[11px] leading-snug font-bold text-muted-foreground"
              role="status"
            >
              {voice.statusLine}
            </p>
          ) : null}
          {voice !== undefined &&
          !voice.active &&
          voice.error === null &&
          voice.hint !== null ? (
            <p className="mt-1.5 shrink-0 text-[11px] leading-snug font-bold text-muted-foreground">
              {voice.hint}
            </p>
          ) : null}
          {voice?.disclosure ? (
            <p className="mt-1.5 shrink-0 text-[11px] leading-snug font-bold text-muted-foreground">
              {voice.disclosure}
            </p>
          ) : null}
          {voice?.transcript ? (
            <p aria-live="polite" className="sr-only">
              {voice.transcript}
            </p>
          ) : null}

          {short ? null : note}
        </>
      }
      initialFocus={() => inputRef.current}
      onClose={handleClose}
      // With the keyboard up there is no page worth showing above the sheet.
      panelClassName="[@container(max-height:500px)]:max-h-[calc(100%-max(env(safe-area-inset-top),var(--safe-area-inset-top,0px)))]"
      returnFocus={() => triggerRef.current}
      title="Hỏi AI"
      titleClassName="comic-title text-2xl leading-none"
    >
      <p className="shrink-0 text-sm leading-snug">{description}</p>

      <div
        aria-label="Cuộc trò chuyện"
        className={cn(
          'mt-3 flex min-h-24 flex-col gap-2 rounded-lg border-2 border-foreground/20 bg-muted/20 p-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          short ? 'shrink-0 grow' : 'flex-1 overflow-y-auto',
        )}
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
          <ChatBubble
            content={message.content}
            cut={message.cut}
            key={message.id}
            role={message.role}
            size="touch"
          />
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
              disabled={voiceActive}
              onClick={retry}
              type="button"
              variant="outline"
            >
              Thử lại
            </Button>
          </div>
        ) : null}

        {!loading ? (
          <PracticeContextButton
            disabled={voiceActive}
            explain={conversation.messages.length === 0}
            practice={practice}
            providerLabel={providerLabel}
            size="touch"
          />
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
              disabled={loading || voiceActive}
              value="none"
            >
              Không
            </ToggleGroupItem>
            <ToggleGroupItem
              className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              disabled={loading || voiceActive || !canRiff}
              value="riff"
            >
              Câu này
            </ToggleGroupItem>
            <ToggleGroupItem
              className="min-h-11 flex-1 rounded-md px-1 text-sm font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              disabled={loading || voiceActive || !canVideo}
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

      {short ? note : null}
    </BottomSheet>
  );
}
