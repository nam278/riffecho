/**
 * "Hỏi tôi 3 câu" quiz card shared by the extension panel and mobile Xem
 * (P2-3): asks the configured AI provider for three multiple-choice
 * questions from the sentences just viewed, grades answers locally and
 * says how many are right — never a score label. One request per tap,
 * never runs in the background.
 */
import { useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { QuizOutcome, QuizQuestion } from '@/lib/quiz';
import { quizCorrectCount } from '@/lib/quiz';
import { cn } from '@/lib/utils';

export type QuizPanelProps = {
  /** Up to five viewed sentences to send; empty hides the card. */
  sentences: readonly string[];
  onAsk: (sentences: string[]) => Promise<QuizOutcome>;
  disabled?: boolean;
  className?: string;
  /** Touch surface (mobile) uses 44pt targets; compact stays in the panel. */
  size?: 'compact' | 'touch';
  /** Draw the comic frame; off inside a drawer/sheet that is already framed. */
  framed?: boolean;
  /** Close the host drawer/sheet from the Đóng button. */
  onClose?: () => void;
};

type QuizState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; reason: string }
  | { status: 'ready'; questions: QuizQuestion[] };

export function QuizPanel({
  sentences,
  onAsk,
  disabled = false,
  className,
  size = 'compact',
  framed = true,
  onClose,
}: QuizPanelProps) {
  const [state, setState] = useState<QuizState>({ status: 'idle' });
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const touch = size === 'touch';
  const actionClass = touch ? 'min-h-11 px-3 text-sm' : 'min-h-9 px-3 text-xs';
  const optionClass = touch ? 'min-h-11 text-sm' : 'min-h-9 text-xs';

  if (sentences.length === 0) return null;

  const ask = async () => {
    if (state.status === 'loading' || disabled) return;
    setState({ status: 'loading' });
    setAnswers([]);
    let outcome: QuizOutcome;
    try {
      outcome = await onAsk([...sentences]);
    } catch {
      outcome = {
        status: 'failed',
        reason: 'Không gọi được AI. Thử lại.',
      };
    }
    if (outcome.status === 'done') {
      setState({ status: 'ready', questions: outcome.questions });
      setAnswers(outcome.questions.map(() => null));
    } else {
      setState({ status: 'error', reason: outcome.reason });
    }
  };

  return (
    <section
      className={cn(
        'flex flex-col gap-2 text-card-foreground',
        framed && 'comic-panel border-2 border-foreground bg-card p-2.5',
        className,
      )}
      data-quiz=""
    >
      {state.status === 'idle' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-xs leading-snug font-bold text-muted-foreground">
            AI soạn 3 câu trắc nghiệm từ tối đa 5 câu bạn vừa xem.
          </p>
          <Button
            className={`shrink-0 gap-1 ${actionClass}`}
            disabled={disabled}
            onClick={() => void ask()}
            type="button"
            variant="outline"
          >
            <Sparkles aria-hidden="true" className="size-3.5" />
            Hỏi tôi 3 câu
          </Button>
        </div>
      ) : null}

      {state.status === 'loading' ? (
        <p
          aria-busy="true"
          className="flex items-center gap-2 text-xs font-bold text-muted-foreground"
          role="status"
        >
          <Loader2
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
          Đang soạn 3 câu hỏi…
        </p>
      ) : null}

      {state.status === 'error' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-xs font-bold" role="alert">
            {state.reason}
          </p>
          <Button
            className={`shrink-0 ${actionClass}`}
            disabled={disabled}
            onClick={() => void ask()}
            type="button"
            variant="outline"
          >
            Thử lại
          </Button>
        </div>
      ) : null}

      {state.status === 'ready' ? (
        <div className="flex flex-col gap-3">
          {state.questions.map((question, questionIndex) => {
            const picked = answers[questionIndex] ?? null;
            const answered = picked !== null;
            return (
              <fieldset
                className="flex flex-col gap-1.5"
                key={`${questionIndex}-${question.question}`}
              >
                <legend className="text-xs leading-snug font-black">
                  {questionIndex + 1}. {question.question}
                </legend>
                <div className="flex flex-col gap-1">
                  {question.options.map((option, optionIndex) => {
                    const correct = optionIndex === question.answer;
                    const chosen = picked === optionIndex;
                    return (
                      <button
                        aria-pressed={chosen}
                        className={cn(
                          'flex w-full items-start gap-2 rounded-md border-2 px-2 py-1.5 text-left leading-snug font-bold transition-colors',
                          optionClass,
                          'focus-visible:outline-3 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                          answered
                            ? correct
                              ? 'border-primary bg-primary/15'
                              : chosen
                                ? 'border-destructive bg-destructive/10'
                                : 'border-foreground/20 opacity-70'
                            : 'border-foreground/30 bg-background hover:bg-muted',
                        )}
                        disabled={answered}
                        key={optionIndex}
                        onClick={() => {
                          setAnswers((previous) => {
                            const next = [...previous];
                            next[questionIndex] = optionIndex;
                            return next;
                          });
                        }}
                        type="button"
                      >
                        {answered && correct ? (
                          <Check
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0"
                          />
                        ) : answered && chosen ? (
                          <X
                            aria-hidden="true"
                            className="mt-0.5 size-3.5 shrink-0"
                          />
                        ) : (
                          <span aria-hidden="true" className="w-3.5 shrink-0" />
                        )}
                        <span className="min-w-0 flex-1">{option}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          {answers.every((answer) => answer !== null) ? (
            <p className="text-sm font-black" role="status">
              Đúng {quizCorrectCount(state.questions, answers)}/
              {state.questions.length}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              className={`gap-1 ${actionClass}`}
              disabled={disabled}
              onClick={() => void ask()}
              type="button"
              variant="outline"
            >
              <Sparkles aria-hidden="true" className="size-3.5" />
              Hỏi bộ khác
            </Button>
            <Button
              className={actionClass}
              onClick={() => {
                if (onClose !== undefined) {
                  onClose();
                } else {
                  setState({ status: 'idle' });
                }
              }}
              type="button"
              variant="outline"
            >
              Đóng
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
