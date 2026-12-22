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

import { ChevronRight, Trash2 } from 'lucide-react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';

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
                <div
                  className="flex min-w-0 items-center gap-1 rounded-xl border-2 border-foreground bg-card py-1 pr-1 pl-3 text-card-foreground"
                  key={item.url}
                >
                  <button
                    aria-label={`Mở ${item.title}`}
                    className="btn-press flex min-h-11 min-w-0 flex-1 flex-col justify-center text-left"
                    onClick={() => onOpenArticle(item.url)}
                    type="button"
                  >
                    <span className="block w-full truncate text-base font-bold">
                      {item.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {item.source} ·{' '}
                      {formatReadingHistoryOpenedAt(item.openedAt, Date.now())}
                    </span>
                  </button>
                  <Button
                    aria-label={`Xoá ${item.title}`}
                    className="min-h-11 min-w-11 shrink-0 bg-destructive/10 px-0 text-destructive"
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
        Gõ từ khoá để tìm trên Google ngay trong app, hoặc dán link một
        bài báo để mở trang gốc — chạm hoặc bôi đen một từ để tra từ.
        Bài nào không mở được trong app sẽ có nút mở bằng trình duyệt
        hệ thống.
      </p>
    </main>
  );
}
