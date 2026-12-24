import type { DictationResult, DictationWordKind } from '@/lib/dictation';
import { cn } from '@/lib/utils';

const WORD_CLASS: Record<DictationWordKind, string> = {
  correct: 'text-foreground',
  // Muted and italic: not graded, said in words by the view's note.
  ignored: 'italic text-muted-foreground',
  near: 'rounded-sm bg-secondary px-0.5 text-secondary-foreground underline decoration-2 decoration-dotted underline-offset-4',
  missing:
    'text-destructive underline decoration-destructive/60 decoration-2 underline-offset-4',
  wrong: 'text-destructive',
};

/**
 * Shared per-word diff for Nghe chép and Luyện **Kiểm tra** (both consume the
 * same `DictationResult`). Separators carry the original
 * spaces/punctuation/hyphens, so concatenating them reproduces
 * the sentence exactly. The lookup hooks stay on the paragraph for dictation.
 */
export function WordDiff({
  result,
  className,
}: {
  result: DictationResult;
  className?: string;
}) {
  return (
    <p
      className={cn('text-base leading-relaxed font-bold', className)}
      data-lookup-scope=""
      data-lookup-text=""
    >
      {result.words.map((word, index) => (
        <span key={`${index}-${word.display}`}>
          {word.separator}
          <span className={WORD_CLASS[word.kind]}>{word.display}</span>
        </span>
      ))}
    </p>
  );
}
