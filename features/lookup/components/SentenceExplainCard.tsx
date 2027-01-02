/**
 * "Giải thích câu này" offer card (#236): anchored at a settled
 * sentence selection in the panel transcript, mirroring the mobile
 * reader/Player offer sheet. States: offer (the selected sentence
 * plus the explicit Giải thích / Tra từ choice) → loading → answer
 * or the AI failure copy. Tapping Giải thích fires exactly one
 * BYOK request carrying only that sentence (the host wires
 * `onExplain` to the panel transport); closing aborts it and drops
 * any late result. Nothing here persists anything. The card closes
 * on Escape or a pointer-down outside it, like the lookup cards'
 * outside-gesture rule.
 */

import { Loader2, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { LookupAnchor } from '@/lib/lookup';

import type { SentenceExplanationOutcome } from '../sentence-explain';
import { SENTENCE_EXPLAIN_FAILED_COPY } from '@/lib/sentence-explain';
import { useLiveAnchor } from '../hooks/useLiveAnchor';
import { positionFor, SpeakButton } from './LookupCard';

type SentenceExplainCardProps = {
  /** The exact selected sentence being explained (display only). */
  sentence: string;
  anchor: LookupAnchor;
  /**
   * Stack depth for the anchored placement. The page overlay and the
   * panel pass the open lookup-card count so this offer always paints
   * above the card whose nested selection opened it (lookup cards use
   * `zIndex: 50 + depth`; an explain card pinned at 50 could sit
   * under a nested card at 51+).
   */
  depth?: number;
  /** Shadow root holding the card, when rendered by a content script. */
  scrollRoot?: EventTarget | null;
  onClose: () => void;
  /** Switch to the lookup card for the same text instead. */
  onLookup: () => void;
  /**
   * Run the one-shot explanation; resolves an outcome (never throws
   * for provider failures).
   */
  onExplain: (
    signal?: AbortSignal,
    again?: boolean,
  ) => Promise<SentenceExplanationOutcome>;
};

type ExplainCardState =
  | { status: 'offer' }
  | { status: 'loading' }
  | { status: 'done'; text: string }
  | { status: 'error'; reason: string };

export function SentenceExplainCard({
  sentence,
  anchor,
  depth = 0,
  scrollRoot = null,
  onClose,
  onLookup,
  onExplain,
}: SentenceExplainCardProps) {
  const [state, setState] = useState<ExplainCardState>({ status: 'offer' });
  const generationRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Outside pointer-down or Escape closes; unmount aborts any
  // in-flight request and invalidates its late result.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const card = cardRef.current;
      // The page surfaces live in a Shadow DOM: a document-level
      // listener sees the host as the target, so use the composed
      // path to tell a click inside the card from one outside it.
      if (card !== null && !event.composedPath().includes(card)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      generationRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [onClose]);

  const runExplain = (again = false) => {
    if (state.status === 'loading') return;
    const generation = ++generationRef.current;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: 'loading' });
    void (async () => {
      let outcome: SentenceExplanationOutcome;
      try {
        outcome = await onExplain(controller.signal, again);
      } catch {
        if (generation !== generationRef.current) return;
        setState({ status: 'error', reason: SENTENCE_EXPLAIN_FAILED_COPY });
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

  const liveAnchor = useLiveAnchor(anchor, scrollRoot);
  const { style, maxHeight } = positionFor(liveAnchor, depth);

  return (
    <div className="fixed z-50" ref={cardRef} style={style}>
      <Card
        aria-label="Giải thích câu này"
        className="pointer-events-auto gap-2 border-2 border-foreground py-2 wrap-anywhere shadow-[4px_4px_0_0_var(--foreground)]"
        data-sentence-explain=""
        role="dialog"
        size="sm"
        style={{ maxHeight }}
      >
      <div className="flex items-start justify-between gap-2 px-2.5">
        <p className="text-sm leading-snug font-black">Giải thích câu này</p>
        <div className="flex shrink-0 items-start gap-1">
          <SpeakButton ariaLabel="Nghe phát âm câu đã chọn" text={sentence} />
          <Button
            aria-label="Đóng"
            className="shrink-0"
            onClick={onClose}
            size="icon-xs"
            type="button"
            variant="ghost"
          >
            <X aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-2.5">
        <p className="text-[11px] font-black tracking-[0.1em] text-muted-foreground uppercase">
          Câu đã chọn
        </p>
        <p
          className="mt-1 border-2 border-foreground bg-accent px-2 py-1.5 text-sm leading-snug font-bold"
          lang="en"
        >
          {sentence}
        </p>

        {state.status === 'offer' ? (
          <div className="mt-2.5 flex flex-col gap-2 pb-1">
            <p className="text-xs leading-snug font-bold text-muted-foreground">
              Chỉ câu này được gửi tới nhà cung cấp AI đã cấu hình để
              giải thích nghĩa và điểm ngữ pháp đáng chú ý.
            </p>
            <div className="grid w-full grid-cols-2 gap-2">
              <Button
                className="min-h-9 w-full min-w-0 gap-1 px-1.5 text-xs"
                onClick={() => runExplain()}
                type="button"
              >
                <Sparkles aria-hidden="true" className="size-3.5" />
                Giải thích câu này
              </Button>
              <Button
                className="min-h-9 w-full min-w-0 px-1.5 text-xs"
                onClick={onLookup}
                type="button"
                variant="outline"
              >
                Tra từ cụm này
              </Button>
            </div>
          </div>
        ) : state.status === 'loading' ? (
          <p
            aria-busy="true"
            className="mt-2.5 flex items-center gap-2 pb-1 text-sm leading-snug font-bold text-muted-foreground"
            role="status"
          >
            <Loader2
              aria-hidden="true"
              className="size-4 shrink-0 animate-spin"
            />
            Đang giải thích…
          </p>
        ) : state.status === 'done' ? (
          <div className="mt-2.5 flex flex-col items-start gap-3 pb-1">
            <p
              className="text-sm leading-relaxed font-bold whitespace-pre-line"
              lang="vi"
            >
              {state.text}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-9 gap-1 px-3 text-sm"
                onClick={() => runExplain(true)}
                type="button"
                variant="outline"
              >
                <Sparkles aria-hidden="true" className="size-3.5" />
                Giải thích khác
              </Button>
              <Button
                className="min-h-9 px-3 text-sm"
                onClick={onClose}
                type="button"
                variant="outline"
              >
                Đóng
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-2.5 flex flex-col items-start gap-3 pb-1">
            <p className="text-sm leading-snug font-bold" role="alert">
              {state.reason}
            </p>
            <Button
              className="min-h-9 px-3 text-sm"
              onClick={onClose}
              type="button"
              variant="outline"
            >
              Đóng
            </Button>
          </div>
        )}
      </div>
      </Card>
    </div>
  );
}
