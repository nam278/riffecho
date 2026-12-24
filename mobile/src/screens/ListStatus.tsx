/**
 * What a channel or playlist list says in place of its rows, and under them:
 * shared by the view in Home and the sheet of the Player.
 */
import { Loader2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';

export function ListWaiting({
  status,
  copy,
  onRetry,
  silent,
}: {
  status: 'loading' | 'missing' | 'error';
  copy: { loading: string; missing: string; error: string };
  onRetry: () => void;
  /** The screen already says it is loading. */
  silent?: boolean;
}) {
  if (status === 'loading') {
    return (
      <p
        aria-hidden={silent || undefined}
        className="flex items-center gap-2 text-sm text-muted-foreground"
      >
        <Loader2
          aria-hidden="true"
          className="size-4 animate-spin motion-reduce:animate-none"
        />
        {copy.loading}
      </p>
    );
  }
  const problem = (
    <p className="text-sm font-bold text-destructive" role="alert">
      {copy[status]}
    </p>
  );
  if (status === 'missing') return problem;
  return (
    <div className="flex flex-col items-start gap-2">
      {problem}
      <Button
        className="min-h-11 px-3"
        onClick={onRetry}
        type="button"
        variant="outline"
      >
        Thử lại
      </Button>
    </div>
  );
}

/** **Xem thêm**: the next page of a list, on a tap. */
export function ListMore({
  more,
  continuation,
  onMore,
}: {
  more: 'idle' | 'loading' | 'error';
  continuation: string | null;
  onMore: () => void;
}) {
  return (
    <>
      {more === 'error' ? (
        <p className="text-sm font-bold text-destructive" role="alert">
          Không tải thêm được. Kiểm tra mạng rồi thử lại.
        </p>
      ) : null}
      {continuation !== null ? (
        // `aria-disabled`, not `disabled`: the focus stays while loading.
        <Button
          aria-disabled={more === 'loading' || undefined}
          className="min-h-11 w-full"
          onClick={onMore}
          type="button"
          variant="outline"
        >
          {more === 'loading'
            ? 'Đang tải…'
            : more === 'error'
              ? 'Thử lại'
              : 'Xem thêm'}
        </Button>
      ) : null}
    </>
  );
}
