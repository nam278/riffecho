/**
 * Scripture reward dialog (v1.32, issue #122).
 *
 * Auto-opens once when a counted check stores a new page: the chapter page
 * when its boss falls, or the final summary at tribulation 81. Paper/scroll
 * styling comes from the active skin tokens (card, ink border, hard shadow,
 * display font); Base UI supplies the focus trap, Escape, backdrop dismissal
 * and focus return. The page is already persisted before the dialog opens, so
 * closing it — by button, Escape or clicking outside — never loses the reward.
 * Sharing lives in the Tàng Kinh Các reader (#125), not this auto-open dialog.
 * The final page puts its status/Thỉnh Kinh card above the long story so the
 * 81 call to action is visible without scrolling.
 */

import { BookOpenText } from 'lucide-react';
import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  dictationGameFinalStatus,
  dictationGameScripturePage,
  dictationGameVolumeByNumber,
  type DictationGameScriptureId,
} from '@/lib/dictation-game';

import '../scripture-dialog.css';
import {
  DICTATION_GAME_SCRIPTURE_CLOSE_LABEL,
  dictationGameFinalProgressLabel,
  dictationGameFinalStatusLine,
  dictationGameScriptureProgress,
  dictationGameScriptureSaveNote,
  dictationGameScriptureStamp,
  type DictationGameSaveStatus,
} from '../copy';
import type { DictationGamePrestigeView } from '../journey';
import { PrestigeCard } from './PrestigeCard';
import { ScriptureStory } from './ScriptureStory';

type DictationGameScriptureDialogProps = {
  /** Page just unlocked by the engine; null keeps the dialog closed. */
  scriptureId: DictationGameScriptureId | null;
  /** Stored `journey.scriptures`, used for the final page's completeness. */
  scriptures: readonly string[];
  /** Best-effort persistence state of the latest counted check. */
  saveStatus: DictationGameSaveStatus;
  /** Thỉnh Kinh card at 81; null when the game profile is not loaded. */
  prestige: DictationGamePrestigeView | null;
  /** Start the new run from the final page; closes this dialog on success. */
  onPrestige: () => void;
  /** Dismiss the dialog; the stored page is untouched. */
  onClose: () => void;
};

export function DictationGameScriptureDialog({
  scriptureId,
  scriptures,
  saveStatus,
  prestige,
  onPrestige,
  onClose,
}: DictationGameScriptureDialogProps) {
  const page =
    scriptureId === null ? null : dictationGameScripturePage(scriptureId);
  const finalStatus =
    page?.kind === 'final'
      ? dictationGameFinalStatus(
          scriptures,
          dictationGameVolumeByNumber(page.volume),
        )
      : null;
  // A story is taller than the dialog: focus its top so the dialog opens at
  // the title instead of scrolling down to the first button.
  const paperRef = useRef<HTMLDivElement | null>(null);

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={page !== null}
    >
      <DialogContent
        className="riff-scripture max-h-[85dvh] gap-0 overflow-y-auto border-2 border-foreground bg-card p-0 shadow-[6px_6px_0_var(--foreground)]"
        data-testid="dictation-game-scripture-dialog"
        initialFocus={paperRef}
      >
        {page !== null ? (
          <>
            <div className="relative border-b-2 border-foreground/20 bg-secondary/40 px-4 pt-4 pb-3">
              <div className="flex items-start justify-between gap-2 pr-8">
                <span className="riff-scripture__stamp inline-flex -rotate-2 items-center rounded-sm border-2 border-primary px-1.5 py-0.5 text-[9px] font-black tracking-[0.08em] text-primary uppercase">
                  {dictationGameScriptureStamp(page)}
                </span>
                <span className="shrink-0 text-[9px] font-black tracking-widest text-muted-foreground uppercase">
                  {dictationGameScriptureProgress(page)}
                </span>
              </div>
              <DialogHeader className="mt-3">
                <DialogTitle className="comic-title text-2xl leading-none">
                  {page.title}
                </DialogTitle>
                <DialogDescription className="text-xs font-bold text-muted-foreground">
                  {page.kind === 'final'
                    ? 'Trang tổng kết hành trình, mở ở kiếp nạn 81.'
                    : 'Trang chân kinh của chặng, mở khi hạ boss.'}
                </DialogDescription>
              </DialogHeader>
            </div>

            {finalStatus !== null && prestige?.eligible ? (
              <div className="mx-3 mt-3">
                <PrestigeCard onPrestige={onPrestige} prestige={prestige} />
              </div>
            ) : finalStatus !== null ? (
              <div className="mx-3 mt-3 rounded-md border-2 border-foreground/30 bg-secondary/40 px-3 py-2">
                <p className="text-[9px] font-black tracking-widest text-muted-foreground uppercase">
                  {dictationGameFinalProgressLabel(finalStatus)}
                </p>
                <p
                  className={
                    finalStatus.complete
                      ? 'mt-1 text-xs font-bold'
                      : 'mt-1 text-xs font-bold text-primary'
                  }
                >
                  {dictationGameFinalStatusLine(finalStatus)}
                </p>
              </div>
            ) : null}

            <div
              className="mx-3 my-3 rounded-md border-2 border-dashed border-foreground/30 bg-background/60 px-3 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              ref={paperRef}
              tabIndex={-1}
            >
              <ScriptureStory moral={page.moral} text={page.text} />
            </div>

            <div className="flex items-center justify-between gap-2 border-t-2 border-foreground/10 bg-muted/40 px-4 py-2">
              <p className="flex min-w-0 items-center gap-1 text-[10px] font-bold text-muted-foreground">
                <BookOpenText aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">
                  {dictationGameScriptureSaveNote(saveStatus)}
                </span>
              </p>
              <DialogClose render={<Button size="sm" variant="outline" />}>
                {DICTATION_GAME_SCRIPTURE_CLOSE_LABEL}
              </DialogClose>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
