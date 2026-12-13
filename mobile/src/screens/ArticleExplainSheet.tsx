/**
 * "Giải thích câu này" sheet (#222, mobile spec §6.10): offered over
 * the original article page when a settled selection is
 * sentence-like and AI is configured. Same bottom-sheet pattern as
 * LookupSheet (drag handle, backdrop close, Escape dismisses, focus
 * returns to the trigger; the host hides the native WebView behind
 * a snapshot while it is open). States: offer (the selected sentence
 * plus the explicit Giải thích / Tra từ choice) → loading → answer
 * or the existing AI failure copy. Tapping Giải thích fires exactly
 * one BYOK request carrying only that sentence; closing aborts it
 * and drops any late result. Nothing here persists anything.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import { Loader2, Sparkles, X } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

import type { ArticleSentenceExplanationOutcome } from '@/state/article-explain';

type ExplainSheetState =
  | { status: 'offer' }
  | { status: 'loading' }
  | { status: 'done'; text: string }
  | { status: 'error'; reason: string };

type ArticleExplainSheetProps = {
  /** The exact selected sentence being explained (display only). */
  sentence: string;
  /** Close and return to the live article page. */
  onClose: () => void;
  /**
   * Switch to the #220 lookup sheet for the same text instead of
   * explaining (the host swaps sheets without un-hiding the page).
   */
  onLookup: (sentence: string) => void;
  /**
   * Run the one-shot explanation for `sentence`; resolves an
   * outcome (never throws for provider failures). The host wires
   * this to `explainArticleSentence` with the live settings.
   */
  onExplain: (signal?: AbortSignal) => Promise<ArticleSentenceExplanationOutcome>;
  triggerRef: RefObject<HTMLElement | null>;
};

export function ArticleExplainSheet({
  sentence,
  onClose,
  onLookup,
  onExplain,
  triggerRef,
}: ArticleExplainSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<ExplainSheetState>({ status: 'offer' });
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  // Mount-only: focus the close button so keyboard users land in the
  // dialog; Escape closes; unmount aborts any in-flight request,
  // invalidates its late result, and returns focus to the trigger.
  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      generationRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
      triggerRef.current?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runExplain = () => {
    if (state.status === 'loading') return;
    const generation = ++generationRef.current;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    void (async () => {
      let outcome: ArticleSentenceExplanationOutcome;
      try {
        outcome = await onExplain(controller.signal);
      } catch {
        // The wired explainer maps provider failures to outcomes; a
        // throw here is outside that contract — still surface the
        // generic AI failure shape instead of hanging on loading.
        if (generation !== generationRef.current) return;
        setState({ status: 'error', reason: 'Không gọi được AI. Thử lại.' });
        return;
      }
      if (generation !== generationRef.current) return;
      if (outcome.status === 'done') {
        setState({ status: 'done', text: outcome.text });
      } else {
        setState({ status: 'error', reason: outcome.reason });
      }
    })();
  };

  return (
    <div
      aria-labelledby="article-explain-title"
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
      <div className="relative max-h-[85dvh] w-full max-w-[560px] overflow-y-auto rounded-t-2xl border-2 border-b-0 border-foreground bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom),var(--safe-area-inset-bottom,0px))]">
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-foreground/30"
        />
        <button
          aria-label="Đóng"
          className="absolute top-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md"
          onClick={onClose}
          ref={closeRef}
          type="button"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
        <p
          className="pr-12 text-base leading-snug font-black"
          id="article-explain-title"
        >
          Giải thích câu này
        </p>

        <div className="mt-3">
          <p className="text-[11px] font-black tracking-[0.1em] text-muted-foreground uppercase">
            Câu đã chọn
          </p>
          <p
            className="mt-1 border-2 border-foreground bg-accent px-2 py-1.5 text-sm leading-snug font-bold"
            lang="en"
          >
            {sentence}
          </p>
        </div>

        {state.status === 'offer' ? (
          <div className="mt-3 flex flex-col items-start gap-2">
            <p className="text-xs leading-snug font-bold text-muted-foreground">
              Chỉ câu này được gửi tới nhà cung cấp AI đã cấu hình để
              giải thích nghĩa và điểm ngữ pháp đáng chú ý.
            </p>
            <Button
              className="min-h-11 px-4 text-sm"
              onClick={runExplain}
              type="button"
            >
              <Sparkles aria-hidden="true" className="size-4" />
              Giải thích câu này
            </Button>
            <Button
              className="min-h-11 px-4 text-sm"
              onClick={() => onLookup(sentence)}
              type="button"
              variant="outline"
            >
              Tra từ cụm này
            </Button>
          </div>
        ) : state.status === 'loading' ? (
          <p
            aria-busy="true"
            className="mt-3 flex items-center gap-2 text-sm leading-snug font-bold text-muted-foreground"
            role="status"
          >
            <Loader2
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
            />
            Đang giải thích…
          </p>
        ) : state.status === 'done' ? (
          <div className="mt-3 flex flex-col items-start gap-3">
            <p
              className="text-sm leading-relaxed font-bold whitespace-pre-line"
              lang="vi"
            >
              {state.text}
            </p>
            <Button
              className="min-h-11 px-4 text-sm"
              onClick={onClose}
              type="button"
              variant="outline"
            >
              Đóng
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col items-start gap-3">
            <p className="text-sm leading-snug font-bold" role="alert">
              {state.reason}
            </p>
            <Button
              className="min-h-11 px-4 text-sm"
              onClick={onClose}
              type="button"
              variant="outline"
            >
              Đóng
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
