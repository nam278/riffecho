/**
 * Trình duyệt dịch home (#218/#219/#220/#224, mobile spec §6.10): the
 * reader tab's landing surface with the smart omnibox — an address
 * opens as-is and a keyword opens a Google search, both in the
 * article WebView through the same `onOpenArticle` seam. While the
 * input is empty, the fixed source presets (#219) show as a grid and
 * the reading history (#224) lists the latest opened articles
 * newest-first (tap reopens, trash deletes one, Xoá tất cả asks
 * inline first). Both sections hide once the input has text; empty
 * history hides its section entirely.
 */
import { useEffect, useState } from 'react';

import { Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';

import { ROW_CARD, ROW_DELETE, ROW_TAP } from '@/screens/card-row';
import {
  clearReadingHistory,
  deleteReadingHistoryEntry,
  formatReadingHistoryOpenedAt,
  loadReadingHistory,
  type ReadingHistoryEntry,
  type ReadingHistoryStore,
} from '@/state/reader-history';
import { READER_PRESETS } from '@/state/reader-presets';
import {
  articleUrlErrorCopy,
  resolveOmniboxInput,
  type ArticleUrlError,
} from '@/state/reader-url';

export function ReaderHomeScreen({
  historyArea,
  onOpenArticle,
}: {
  /** Reading-history area (#224); absent hides the history section. */
  historyArea?: ReadingHistoryStore;
  onOpenArticle: (url: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<ArticleUrlError | null>(null);
  const [history, setHistory] = useState<ReadingHistoryEntry[]>([]);
  const [confirmingClear, setConfirmingClear] = useState(false);

  // Fresh load on every mount (returning from an article remounts this
  // screen): corrupt/unreadable storage reads as empty inside
  // `loadReadingHistory`, so a broken record simply hides the section.
  useEffect(() => {
    if (historyArea === undefined) return;
    let cancelled = false;
    void loadReadingHistory(historyArea).then((entries) => {
      if (!cancelled) setHistory(entries);
    });
    return () => {
      cancelled = true;
    };
  }, [historyArea]);

  const submit = () => {
    const result = resolveOmniboxInput(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    onOpenArticle(result.url);
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-4 pb-[calc(1rem+var(--tab-bar-clearance))]">
      <header>
        <h1 className="comic-title text-2xl leading-none">Trình duyệt dịch</h1>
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
          aria-label="Địa chỉ web hoặc từ khoá tìm kiếm"
          autoCapitalize="none"
          autoCorrect="off"
          className="min-h-11 min-w-0 flex-1 rounded-xl border-2 border-foreground bg-card px-3 text-base text-card-foreground"
          inputMode="url"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
            // Typing hides the history section; an armed clear-all
            // confirm must not survive to reappear armed on clear.
            if (event.target.value.length > 0) setConfirmingClear(false);
          }}
          placeholder="Dán link, gõ địa chỉ web hoặc từ khoá…"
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
        <>
          <section aria-label="Nguồn đọc sẵn" className="flex flex-col gap-2">
            <h2 className="text-sm font-black">Nguồn đọc sẵn</h2>
            <div className="grid grid-cols-2 gap-2">
              {READER_PRESETS.map((preset) => (
                <button
                  className="btn-press flex min-h-11 min-w-0 items-center justify-start gap-2 bg-card p-2 text-left text-card-foreground"
                  key={preset.id}
                  onClick={() => onOpenArticle(preset.url)}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-xs font-black text-secondary-foreground"
                  >
                    {preset.mark}
                  </span>
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight font-bold">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
          </section>

        {history.length > 0 ? (
          <section aria-label="Lịch sử" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black">Lịch sử</h2>
              {!confirmingClear ? (
                <Button
                  className="min-h-11 shrink-0 px-3 text-destructive"
                  onClick={() => setConfirmingClear(true)}
                  type="button"
                  variant="ghost"
                >
                  Xoá tất cả
                </Button>
              ) : null}
            </div>
            {confirmingClear ? (
              <div
                className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2"
                role="alert"
              >
                <span className="min-w-0 flex-1 text-sm font-bold">
                  Xoá toàn bộ lịch sử trên máy này?
                </span>
                <Button
                  className="min-h-11 shrink-0 rounded-md px-3 text-sm"
                  onClick={() => {
                    setConfirmingClear(false);
                    setHistory([]);
                    if (historyArea !== undefined) {
                      void clearReadingHistory(historyArea);
                    }
                  }}
                  type="button"
                  variant="destructive"
                >
                  Xoá tất cả
                </Button>
                <Button
                  className="min-h-11 shrink-0 rounded-md px-3 text-sm"
                  onClick={() => setConfirmingClear(false)}
                  type="button"
                  variant="outline"
                >
                  Huỷ
                </Button>
              </div>
            ) : null}
            <div className="grid gap-2">
              {history.map((item) => (
                <div className={`${ROW_CARD} flex items-center`} key={item.url}>
                  <button
                    aria-label={`Mở ${item.title}`}
                    className={ROW_TAP}
                    onClick={() => onOpenArticle(item.url)}
                    type="button"
                  >
                    <span className="min-w-0 flex-1 px-1">
                      <span className="block truncate text-sm font-bold">
                        {item.title}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.source} ·{' '}
                        {formatReadingHistoryOpenedAt(item.openedAt, Date.now())}
                      </span>
                    </span>
                  </button>
                  <Button
                    aria-label={`Xoá ${item.title}`}
                    className={ROW_DELETE}
                    onClick={() => {
                      if (historyArea !== undefined) {
                        void deleteReadingHistoryEntry(historyArea, item.url).then(
                          setHistory,
                        );
                      }
                    }}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 aria-hidden="true" className="size-5" />
                  </Button>
                </div>
              ))}
            </div>
          </section>
        ) : null}
        </>
      ) : null}

      <p className="text-sm leading-snug text-muted-foreground">
        Từ khoá bạn gõ được tìm trên Google. Chạm hoặc bôi đen từ trong bài để tra nghĩa.
      </p>
    </main>
  );
}
