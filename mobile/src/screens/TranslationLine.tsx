/**
 * Translated Vietnamese line under a sentence row (Xem transcript, Luyện
 * list): shared by both so their typography, ink ratio and pending copy
 * stay identical. Never a tap-word target (no `data-lookup-text`), and
 * rendered only for exposed sentences — callers hide it on concealed
 * Nghe chép rows.
 */
import {
  transcriptLineCss,
  type TranscriptLineStyle,
} from '@riff/lib/transcript-style';

export function TranslationLine({
  translation,
  translating = false,
  transcriptStyle,
  basePx,
  className = '',
}: {
  translation: string | null;
  translating?: boolean;
  transcriptStyle: TranscriptLineStyle;
  basePx: number;
  className?: string;
}) {
  if (translation !== null && translation.length > 0) {
    return (
      <span
        className={`mt-0.5 block leading-snug font-medium italic text-foreground/75 select-none dark:text-foreground/85 ${className}`}
        lang="vi"
        style={transcriptLineCss(transcriptStyle, basePx)}
      >
        {translation}
      </span>
    );
  }
  if (!translating) return null;
  return (
    <span
      className="mt-0.5 block text-[11px] leading-snug font-bold italic text-foreground/75 select-none dark:text-foreground/85"
      lang="vi"
      style={transcriptLineCss(transcriptStyle, 11)}
    >
      Đang dịch…
    </span>
  );
}
