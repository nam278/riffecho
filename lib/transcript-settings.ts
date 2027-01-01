/**
 * Pure view-model for Settings → Hiển thị → Transcript (owner request 2027-01-02).
 *
 * Keeps labels, bounds and style patches out of both Settings surfaces.
 * Persistence still takes a full `TranscriptStyle`; every patch preserves
 * the sibling line by reference so slider ticks never touch the other line.
 */

import {
  PAGE_SUBTITLE_FONT_OPTIONS,
  PAGE_SUBTITLE_LINE_LABELS,
  PAGE_SUBTITLE_SIZE_STEP,
  PAGE_SUBTITLE_WEIGHT_STEP,
  pageSubtitleFontHint,
} from './page-subtitle-settings';
import {
  TRANSCRIPT_SIZE_MAX,
  TRANSCRIPT_SIZE_MIN,
  TRANSCRIPT_WEIGHT_MAX,
  TRANSCRIPT_WEIGHT_MIN,
  createDefaultTranscriptStyle,
  isTranscriptStyle,
  type TranscriptLineStyle,
  type TranscriptStyle,
} from './transcript-style';

export type TranscriptLineId = 'en' | 'vi';

export const TRANSCRIPT_LINE_LABELS = PAGE_SUBTITLE_LINE_LABELS;
export const TRANSCRIPT_FONT_OPTIONS = PAGE_SUBTITLE_FONT_OPTIONS;
export const TRANSCRIPT_WEIGHT_STEP = PAGE_SUBTITLE_WEIGHT_STEP;
export const TRANSCRIPT_SIZE_STEP = PAGE_SUBTITLE_SIZE_STEP;
export const TRANSCRIPT_FONT_HINT = pageSubtitleFontHint;
export const TRANSCRIPT_RESET_ALL_HINT =
  'Đưa EN và VI về mặc định; không đụng kiểu phụ đề.';

export function patchTranscriptLine(
  style: TranscriptStyle,
  line: TranscriptLineId,
  patch: Partial<TranscriptLineStyle>,
): TranscriptStyle {
  const current = style[line];
  const next: TranscriptLineStyle = { ...current, ...patch };
  if (typeof patch.fontWeight === 'number') {
    next.fontWeight = clampInteger(
      patch.fontWeight,
      TRANSCRIPT_WEIGHT_MIN,
      TRANSCRIPT_WEIGHT_MAX,
      current.fontWeight,
    );
  }
  if (typeof patch.sizePercent === 'number') {
    next.sizePercent = clampInteger(
      patch.sizePercent,
      TRANSCRIPT_SIZE_MIN,
      TRANSCRIPT_SIZE_MAX,
      current.sizePercent,
    );
  }
  if (!TRANSCRIPT_FONT_OPTIONS.some((o) => o.value === next.fontFamily)) {
    next.fontFamily = current.fontFamily;
  }
  return { ...style, [line]: next };
}

export function resetTranscriptLine(
  style: TranscriptStyle,
  line: TranscriptLineId,
): TranscriptStyle {
  const defaults = createDefaultTranscriptStyle();
  return { ...style, [line]: defaults[line] };
}

export function resetTranscriptStyle(): TranscriptStyle {
  return createDefaultTranscriptStyle();
}

/** One line summary shown on the collapsed card. */
export function transcriptLineSummary(line: TranscriptLineStyle): string {
  const label =
    TRANSCRIPT_FONT_OPTIONS.find((option) => option.value === line.fontFamily)
      ?.label ?? line.fontFamily;
  return `${label} · ${line.fontWeight} · ${
    line.italic ? 'Nghiêng' : 'Thường'
  } · ${line.sizePercent}%`;
}

function clampInteger(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Re-export for callers that only need the style guard. */
export { isTranscriptStyle };
export type { TranscriptStyle };
