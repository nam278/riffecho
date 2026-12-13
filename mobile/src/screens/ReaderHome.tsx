/**
 * Trình duyệt dịch home (#218/#219, mobile spec §6.10): the reader
 * tab's landing surface with the article address entry. While the
 * input is empty, the fixed source presets (#219) show as a grid —
 * tapping one opens its homepage directly in the article WebView
 * through the same `onOpenArticle` seam as a typed address. Keyword
 * search and reading history land on this same surface in later
 * tickets (#220/#224).
 */
import { useState } from 'react';

import { ChevronRight } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';

import { READER_PRESETS } from '@/state/reader-presets';
import {
  articleUrlErrorCopy,
  normalizeArticleUrl,
  type ArticleUrlError,
} from '@/state/reader-url';

export function ReaderHomeScreen({
  onOpenArticle,
}: {
  onOpenArticle: (url: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<ArticleUrlError | null>(null);

  const submit = () => {
    const result = normalizeArticleUrl(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    onOpenArticle(result.url);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-4">
      <header>
        <h1 className="text-2xl leading-none font-black">Trình duyệt dịch</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Đọc báo tiếng Anh ngay trong app.
        </p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Input
          aria-label="Địa chỉ bài báo"
          autoCapitalize="none"
          autoCorrect="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-card-foreground"
          inputMode="url"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          placeholder="Dán link bài báo hoặc gõ địa chỉ web…"
          spellCheck={false}
          value={draft}
        />
        <Button
          className="min-h-11 shrink-0 rounded-xl px-4"
          disabled={draft.trim().length === 0}
          type="submit"
        >
          Mở
        </Button>
      </form>
      {error !== null ? (
        <p className="-mt-2 text-sm font-bold text-destructive" role="alert">
          {articleUrlErrorCopy(error)}
        </p>
      ) : null}

      {draft.trim().length === 0 ? (
        <section aria-label="Nguồn đọc sẵn" className="flex flex-col gap-2">
          <h2 className="text-sm font-black">Nguồn đọc sẵn</h2>
          <div className="grid gap-2">
            {READER_PRESETS.map((preset) => (
              <button
                className="btn-press flex min-h-11 w-full items-center gap-3 rounded-xl border-2 border-foreground bg-card px-3 py-2 text-left text-card-foreground"
                key={preset.id}
                onClick={() => onOpenArticle(preset.url)}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-lg border-2 border-foreground bg-secondary text-sm font-black text-secondary-foreground"
                >
                  {preset.mark}
                </span>
                <span className="min-w-0 flex-1 truncate text-base font-bold">
                  {preset.label}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground"
                />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <p className="text-sm leading-snug text-muted-foreground">
        Dán link một bài báo để mở trang gốc ngay trong app — chạm một từ
        để tra từ. Bài nào bị chặn sẽ tự hiện bản trích đoạn.
      </p>
    </main>
  );
}
