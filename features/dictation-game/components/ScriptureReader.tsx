/**
 * Scripture reader (v1.32, issue #123).
 *
 * A paper page on top of Tàng Kinh Các. Base UI supplies the modal focus
 * trap, Escape handling and focus return, and the reader nests under the
 * library shell so Escape closes only this page. Arrow keys move between the
 * opened pages; the footer repeats the same controls for pointer users. The
 * page is read-only: nothing is written. `Chia sẻ` exports the current page
 * as a local PNG (issue #125), with a toast and an in-flight guard.
 */

import { Share2, X } from 'lucide-react';
import { useEffect, useRef, type ElementType } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer';
import { cn } from '@/lib/utils';
import {
  dictationGameFinalStatus,
  dictationGameVolumeByNumber,
  type DictationGameScriptureId,
} from '@/lib/dictation-game';

import {
  DICTATION_GAME_LIBRARY_CLOSE_LABEL,
  DICTATION_GAME_LIBRARY_NEXT,
  DICTATION_GAME_LIBRARY_PREVIOUS,
  DICTATION_GAME_SHARE_ACTION,
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusLine,
  dictationGameScriptureProgress,
  dictationGameScriptureStamp,
} from '../copy';
import { useDictationGameShare } from '../hooks/useDictationGameShare';
import { dictationGameTargetOwnsArrowKeys } from '../keys';
import {
  dictationGameLibraryReaderPosition,
  type DictationGameLibraryReaderPage,
} from '../library';
import { dictationGameSharePageCard } from '../share';
import { ScriptureStory } from './ScriptureStory';

type ScriptureReaderProps = {
  narrow: boolean;
  page: DictationGameLibraryReaderPage;
  pages: readonly DictationGameLibraryReaderPage[];
  /** Stored `journey.scriptures`, used for the final page's completeness. */
  scriptures: readonly string[];
  onOpenChange: (open: boolean) => void;
  onNavigate: (id: DictationGameScriptureId) => void;
};

export function ScriptureReader({
  narrow,
  page,
  pages,
  scriptures,
  onOpenChange,
  onNavigate,
}: ScriptureReaderProps) {
  const paperRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const position = dictationGameLibraryReaderPosition(pages, page.id);
  const previousId = position?.previousId ?? null;
  const nextId = position?.nextId ?? null;
  const finalStatus =
    page.page.kind === 'final'
      ? dictationGameFinalStatus(
          scriptures,
          dictationGameVolumeByNumber(page.page.volume),
        )
      : null;
  const { busy: sharing, exportCard } = useDictationGameShare();
  const shareCard = dictationGameSharePageCard(page.page, scriptures);

  // Pages are long stories and the scroll body is reused across pages, so a
  // page change starts the next story from its title.
  useEffect(() => {
    if (bodyRef.current !== null) {
      bodyRef.current.scrollTop = 0;
    }
  }, [page.id]);

  // The reader is modal, so arrow keys can be global for its lifetime. A
  // disabled prev/next button may drop focus, so a popup keydown handler alone
  // would miss the next press. The listener runs in the capture phase because
  // Base UI's Dialog and Drawer popups stop arrow keys from bubbling to the
  // document. A capture listener sees the key before the focused control, so
  // it must step aside when the target owns the arrow keys itself: text
  // fields (caret), selects, and roving-focus widgets (tabs, sliders, radio
  // and toolbar groups, such as the quyển selector).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (dictationGameTargetOwnsArrowKeys(event.target)) {
        return;
      }
      if (event.key === 'ArrowLeft' && previousId !== null) {
        event.preventDefault();
        onNavigate(previousId);
      } else if (event.key === 'ArrowRight' && nextId !== null) {
        event.preventDefault();
        onNavigate(nextId);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [nextId, onNavigate, previousId]);

  const footer = (
    <div className="mt-auto flex flex-wrap items-center gap-1.5">
      <Button
        disabled={previousId === null}
        onClick={() => {
          if (previousId !== null) {
            onNavigate(previousId);
          }
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {DICTATION_GAME_LIBRARY_PREVIOUS}
      </Button>
      <Button
        disabled={nextId === null}
        onClick={() => {
          if (nextId !== null) {
            onNavigate(nextId);
          }
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {DICTATION_GAME_LIBRARY_NEXT}
      </Button>
      <Button
        className="ml-auto"
        disabled={sharing}
        onClick={() => {
          void exportCard(shareCard);
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        <Share2 aria-hidden="true" />
        {DICTATION_GAME_SHARE_ACTION}
      </Button>
      <Button
        onClick={() => onOpenChange(false)}
        size="sm"
        type="button"
      >
        {DICTATION_GAME_LIBRARY_CLOSE_LABEL}
      </Button>
    </div>
  );

  const renderBody = (Title: ElementType, Description: ElementType) => (
    <div
      className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3"
      ref={bodyRef}
    >
      <div className="border-b-2 border-foreground/20 bg-secondary/40 px-3 pt-3 pb-2">
        <div className="flex items-start justify-between gap-2 pr-8">
          <span className="riff-scripture__stamp inline-flex -rotate-2 items-center rounded-sm border-2 border-primary px-1.5 py-0.5 text-[9px] font-black tracking-[0.08em] text-primary uppercase">
            {dictationGameScriptureStamp(page.page)}
          </span>
          <span className="shrink-0 text-[9px] font-black tracking-widest text-muted-foreground uppercase">
            {dictationGameScriptureProgress(page.page)}
          </span>
        </div>
        <div className="mt-2 flex flex-col gap-0.5">
          <Title className="comic-title text-2xl leading-none">
            {page.page.title}
          </Title>
          <Description className="text-xs font-bold text-muted-foreground">
            {page.page.kind === 'final'
              ? 'Trang tổng kết hành trình, mở ở kiếp nạn 81.'
              : 'Trang chân kinh của chặng, mở khi hạ boss.'}
          </Description>
        </div>
      </div>

      <div className="riff-scripture flex flex-col gap-2" key={page.id}>
        <div
          className="rounded-md border-2 border-dashed border-foreground/30 bg-background/60 px-3 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          ref={paperRef}
          tabIndex={-1}
        >
          <ScriptureStory moral={page.page.moral} text={page.page.text} />
        </div>

        {finalStatus !== null ? (
          <div className="rounded-md border-2 border-foreground/30 bg-secondary/40 px-3 py-2">
            <p className="text-[9px] font-black tracking-widest text-muted-foreground uppercase">
              {dictationGameFinalProgressLabel(finalStatus)}
            </p>
            <p
              className={cn(
                'mt-1 text-xs font-bold',
                !finalStatus.complete && 'text-primary',
              )}
            >
              {dictationGameFinalStatusLine(finalStatus)}
            </p>
          </div>
        ) : null}
      </div>

      {footer}

      <p aria-live="polite" className="sr-only">
        {`Trang ${(position?.index ?? 0) + 1}/${position?.total ?? 1} · ${page.page.title}`}
      </p>
    </div>
  );

  if (narrow) {
    return (
      <Drawer onOpenChange={onOpenChange} open showSwipeHandle>
        <DrawerContent
          className="h-[92dvh] max-h-[92dvh] border-2 border-foreground bg-card text-card-foreground"
          initialFocus={paperRef}
        >
          <DrawerClose
            render={
              <Button
                aria-label="Đóng trang kinh"
                className="absolute top-2 right-2 z-10"
                size="icon-sm"
                type="button"
                variant="ghost"
              />
            }
          >
            <X aria-hidden="true" />
          </DrawerClose>
          {renderBody(DrawerTitle, DrawerDescription)}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog onOpenChange={onOpenChange} open>
      <DialogContent
        className="grid h-[85dvh] max-h-[640px] grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden border-2 border-foreground bg-card p-0 text-card-foreground shadow-[6px_6px_0_var(--foreground)] sm:max-w-lg"
        initialFocus={paperRef}
      >
        {renderBody(DialogTitle, DialogDescription)}
      </DialogContent>
    </Dialog>
  );
}
