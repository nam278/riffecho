/**
 * Quiz hiểu bài on a modal surface (P2-3, owner 2027-01-02): bottom drawer
 * on narrow panels, centered dialog on wide panels, matching `/btw` and
 * Hành trình. The shared QuizPanel runs inside and resets per opening.
 */
import { X } from 'lucide-react';
import type { ElementType } from 'react';

import { QuizPanel } from '@/components/quiz/QuizPanel';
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
import { useNarrowPanel } from '@/features/ai/hooks/useNarrowPanel';
import type { QuizOutcome } from '@/lib/quiz';

export type QuizDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sentences: readonly string[];
  onAsk: (sentences: string[]) => Promise<QuizOutcome>;
  disabled?: boolean;
};

const QUIZ_DESCRIPTION = 'Trắc nghiệm hiểu nội dung từ những câu bạn vừa xem.';

function QuizHeader({
  Title,
  Description,
}: {
  Title: ElementType;
  Description: ElementType;
}) {
  return (
    <div className="flex flex-col gap-1 text-left">
      <Title className="comic-title text-2xl">Quiz hiểu bài</Title>
      <Description className="text-sm">{QUIZ_DESCRIPTION}</Description>
    </div>
  );
}

export function QuizDialog({
  open,
  onOpenChange,
  sentences,
  onAsk,
  disabled = false,
}: QuizDialogProps) {
  const narrow = useNarrowPanel();
  const panel = (
    <QuizPanel
      disabled={disabled}
      framed={false}
      onAsk={onAsk}
      onClose={() => onOpenChange(false)}
      sentences={sentences}
    />
  );

  if (narrow) {
    return (
      <Drawer onOpenChange={onOpenChange} open={open} showSwipeHandle>
        <DrawerContent className="max-h-[85dvh] border-2 border-foreground bg-card text-card-foreground">
          <DrawerClose
            render={
              <Button
                aria-label="Đóng"
                className="absolute top-2 right-2 z-10"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>
          <DrawerHeader className="pr-12 pb-0">
            <QuizHeader
              Description={DrawerDescription}
              Title={DrawerTitle}
            />
          </DrawerHeader>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-2 pb-4">
            {panel}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto border-2 border-foreground bg-card shadow-[6px_6px_0_var(--foreground)] sm:max-w-md">
        <DialogHeader className="pr-8">
          <QuizHeader
            Description={DialogDescription}
            Title={DialogTitle}
          />
        </DialogHeader>
        {panel}
      </DialogContent>
    </Dialog>
  );
}
