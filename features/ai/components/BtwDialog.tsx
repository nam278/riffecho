import { Loader2, Mic, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  type ElementType,
  type KeyboardEvent,
} from 'react';

import { ChatBubble } from '@/components/ChatBubble';
import { PracticeContextButton } from '@/components/PracticeContextButton';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  btwDisclosure,
  type BtwPractice,
} from '@/lib/btw-practice';
import type { BtwVoiceView } from '@/lib/btw-voice';
import { cn } from '@/lib/utils';

import {
  BTW_QUESTION_MAX_LENGTH,
  btwFailureCopy,
  type BtwContext,
} from '../btw';
import type { BtwConversation } from '../hooks/useBtwChat';
import { useNarrowPanel } from '../hooks/useNarrowPanel';

export type BtwDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversation: BtwConversation;
  canRiff: boolean;
  canVideo: boolean;
  providerLabel: string;
  onDraftChange: (draft: string) => void;
  onContextChange: (context: BtwContext) => void;
  onSend: () => void;
  onStop: () => void;
  onNewChat: () => void;
  /** "Tạo context luyện nói". */
  practice: BtwPractice;
  /** Voice question input using the same Máy nghe engine as Luyện. */
  voice?: BtwVoiceView;
  /** Chat without video context (toolbar popup). */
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
  'Hỏi nối tiếp theo video. Chat chỉ nằm trong phiên panel và giữ riêng cho từng video.';

function NewChatButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      aria-label="Cuộc trò chuyện mới"
      onClick={onClick}
      size="icon-sm"
      type="button"
      variant="ghost"
    >
      <RotateCcw aria-hidden="true" />
    </Button>
  );
}

/** Same header copy for the drawer title and the dialog title. */
function BtwHeader({
  Title,
  Description,
  locked,
  onNewChat,
  description,
}: {
  Title: ElementType;
  Description: ElementType;
  locked: boolean;
  onNewChat: () => void;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-2 text-left">
      <div className="flex flex-col gap-2">
        <Title className="comic-title text-2xl">Hỏi AI</Title>
        <Description className="text-sm">{description}</Description>
      </div>
      {locked ? <NewChatButton onClick={onNewChat} /> : null}
    </div>
  );
}

/**
 * Controlled `/btw` chat view; conversation state lives in `useBtwChat`.
 * Narrow panels use a bottom drawer so the chat keeps the full panel width;
 * wide panels keep the centered dialog.
 */
export function BtwDialog({
  open,
  onOpenChange,
  conversation,
  canRiff,
  canVideo,
  providerLabel,
  onDraftChange,
  onContextChange,
  onSend,
  onStop,
  onNewChat,
  practice,
  voice,
  showContext = true,
  description = BTW_DESCRIPTION,
  emptyHint = 'Hỏi nối tiếp về video hoặc câu đang học. Chat chỉ nằm trong phiên panel.',
  placeholder,
}: BtwDialogProps) {
  const narrow = useNarrowPanel();
  const loading = conversation.status === 'loading';
  const voiceActive = voice?.active ?? false;
  const voiceDisabled =
    voice === undefined ||
    loading ||
    !voice.ready ||
    (!voice.active && !voice.supported) ||
    voice.requesting ||
    voice.stopping;
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      voice?.cancel();
    }
    onOpenChange(next);
  };
  const handleNewChat = () => {
    voice?.cancel();
    onNewChat();
  };
  const lastMessage =
    conversation.messages[conversation.messages.length - 1] ?? null;
  const liveText =
    loading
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

  const failed = conversation.failedPractice;
  const retry = () => (failed === null ? onSend() : practice.start(failed));

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const node = scrollRef.current;
    if (node === null) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [
    conversation.failure,
    conversation.messages,
    conversation.status,
    open,
  ]);

  useEffect(() => {
    if (open && conversation.status !== 'loading') {
      inputRef.current?.focus();
    }
  }, [conversation.status, open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) {
      return;
    }
    if (
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    ) {
      return;
    }
    event.preventDefault();
    // Enter still held from the lookup row that opened this chat sends nothing.
    if (event.repeat) {
      return;
    }
    if (voiceActive) {
      return;
    }
    if (conversation.draft.trim().length > 0 && !loading) {
      onSend();
    }
  };

  const body = (
    <>
      <div
        aria-label="Cuộc trò chuyện"
        className={cn(
          'flex flex-col gap-2 overflow-y-auto rounded-lg border-2 border-foreground/20 bg-muted/20 p-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          narrow ? 'min-h-0 flex-1' : 'max-h-[45dvh] min-h-24',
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
            className="flex flex-col gap-1.5 rounded-lg border-2 border-destructive/40 bg-destructive/10 p-2"
            role="alert"
          >
            <p className="text-xs leading-snug font-bold text-destructive">
              {btwFailureCopy(conversation.failure, providerLabel)}
            </p>
            <Button
              className="self-start"
              disabled={voiceActive}
              onClick={retry}
              size="xs"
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
          />
        ) : null}
      </div>

      <p aria-live="polite" className="sr-only">
        {liveText}
      </p>

      {showContext && conversation.locked ? (
        <div className="flex items-center gap-2 rounded-md border-2 border-foreground/20 bg-muted/40 px-2 py-1.5">
          <span className="text-[11px] font-bold text-muted-foreground">
            Ngữ cảnh: {CONTEXT_LABELS[conversation.context]} · đã khoá cho cuộc
            chat này
          </span>
        </div>
      ) : showContext ? (
        <div className="flex flex-col gap-1.5">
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
              className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              disabled={loading || voiceActive}
              value="none"
            >
              Không
            </ToggleGroupItem>
            <ToggleGroupItem
              className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              disabled={loading || voiceActive || !canRiff}
              value="riff"
            >
              Câu này
            </ToggleGroupItem>
            <ToggleGroupItem
              className="h-7 flex-1 rounded-md px-1 text-[11px] font-black data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              disabled={loading || voiceActive || !canVideo}
              value="video"
            >
              Cả video
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="text-[11px] leading-snug font-bold text-muted-foreground">
            {CONTEXT_HINTS[selectedContext]}
          </p>
        </div>
      ) : null}

      <div className="flex items-end gap-1.5">
        <Textarea
          aria-label="Câu hỏi"
          autoFocus
          className="max-h-40 min-h-10 resize-none border-2 border-foreground text-sm font-bold"
          disabled={loading}
          maxLength={BTW_QUESTION_MAX_LENGTH}
          onChange={(event) => onDraftChange(event.target.value)}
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
            disabled={voiceDisabled}
            onClick={voice.active ? voice.stop : voice.start}
            size="icon"
            type="button"
            variant={voice.active ? 'destructive' : 'outline'}
          >
            {voice.requesting || voice.stopping ? (
              <Loader2 aria-hidden="true" className="animate-spin" />
            ) : voice.active ? (
              <Square aria-hidden="true" />
            ) : (
              <Mic aria-hidden="true" />
            )}
          </Button>
        ) : null}
        {loading ? (
          <Button
            aria-label="Dừng trả lời"
            onClick={onStop}
            size="icon"
            type="button"
            variant="outline"
          >
            <Square aria-hidden="true" />
          </Button>
        ) : (
          <Button
            aria-label="Gửi câu hỏi"
            disabled={
              voiceActive || conversation.draft.trim().length === 0
            }
            onClick={onSend}
            size="icon"
            type="button"
          >
            <Send aria-hidden="true" />
          </Button>
        )}
      </div>

      {voice?.error ? (
        <p
          className="text-[11px] leading-snug font-bold text-destructive"
          role="alert"
        >
          {voice.error}
        </p>
      ) : null}
      {voice?.statusLine ? (
        <p
          className="text-[11px] leading-snug font-bold text-muted-foreground"
          role="status"
        >
          {voice.statusLine}
        </p>
      ) : null}
      {voice !== undefined &&
      !voice.active &&
      voice.error === null &&
      voice.hint !== null ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {voice.hint}
        </p>
      ) : null}
      {voice?.disclosure ? (
        <p className="text-[11px] leading-snug font-bold text-muted-foreground">
          {voice.disclosure}
        </p>
      ) : null}
      {voice?.transcript ? (
        <p aria-live="polite" className="sr-only">
          {voice.transcript}
        </p>
      ) : null}

      <p className="text-[11px] leading-snug font-bold text-muted-foreground">
        {btwDisclosure(providerLabel, practice.video)}
      </p>
    </>
  );

  if (narrow) {
    return (
      <Drawer open={open} onOpenChange={handleOpenChange} showSwipeHandle>
        <DrawerContent className="h-[85dvh] max-h-[85dvh]">
          <DrawerClose
            render={
              <Button
                aria-label="Đóng"
                className="absolute top-2 right-2"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>

          <DrawerHeader className="pr-12 pb-0">
            <BtwHeader
              Description={DrawerDescription}
              Title={DrawerTitle}
              description={description}
              locked={conversation.locked}
              onNewChat={handleNewChat}
            />
          </DrawerHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-2 px-4 pt-2 pb-4">
            {body}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader className="pr-8">
          <BtwHeader
            Description={DialogDescription}
            Title={DialogTitle}
            description={description}
            locked={conversation.locked}
            onNewChat={handleNewChat}
          />
        </DialogHeader>

        {body}
      </DialogContent>
    </Dialog>
  );
}
