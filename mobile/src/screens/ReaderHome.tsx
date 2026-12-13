/**
 * Trình duyệt dịch home (#218, mobile spec §6.10): the reader tab's
 * landing surface with the article address entry. URL-only in this
 * ticket — keyword search (GDELT), source presets and reading
 * history land on this same surface in later tickets (#219/#220/
 * #224), reusing `state/reader-url` for the address branch.
 */
import { useState } from 'react';

import { Button } from '@riff/components/ui/button';
import { Input } from '@riff/components/ui/input';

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

      <p className="text-sm leading-snug text-muted-foreground">
        Dán link một bài báo để mở trang gốc ngay trong app — chạm một từ
        để tra từ. Bài nào bị chặn sẽ tự hiện bản trích đoạn.
      </p>
    </main>
  );
}
