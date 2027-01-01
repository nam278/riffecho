/**
 * Transcript typography (owner request 2027-01-02).
 *
 * The sentence list in both apps (Xem, Luyện and the platform queue) shares
 * one global font style for the English sentence and the Vietnamese
 * translation. Pure so storage, Settings and both renderers resolve the same
 * values without Chrome or the DOM. Colours stay token-driven so the
 * active/inactive readability rules live in one place.
 */

import {
  PAGE_SUBTITLE_FONT_FAMILIES,
  PAGE_SUBTITLE_FONT_STACKS,
  PAGE_SUBTITLE_SIZE_MAX,
  PAGE_SUBTITLE_SIZE_MIN,
  PAGE_SUBTITLE_WEIGHT_MAX,
  PAGE_SUBTITLE_WEIGHT_MIN,
  isPageSubtitleFontFamily,
  type PageSubtitleFontFamily,
} from './page-subtitle-style';

export type TranscriptFontFamily = PageSubtitleFontFamily;

export const TRANSCRIPT_FONT_FAMILIES = PAGE_SUBTITLE_FONT_FAMILIES;
export const TRANSCRIPT_WEIGHT_MIN = PAGE_SUBTITLE_WEIGHT_MIN;
export const TRANSCRIPT_WEIGHT_MAX = PAGE_SUBTITLE_WEIGHT_MAX;
export const TRANSCRIPT_SIZE_MIN = PAGE_SUBTITLE_SIZE_MIN;
export const TRANSCRIPT_SIZE_MAX = PAGE_SUBTITLE_SIZE_MAX;

export type TranscriptLineStyle = {
  fontFamily: TranscriptFontFamily;
  /** 300–900; Bangers only has a real 400 face. */
  fontWeight: number;
  italic: boolean;
  /** 75–160; multiplies each surface's base text size. */
  sizePercent: number;
};

export type TranscriptStyle = {
  en: TranscriptLineStyle;
  vi: TranscriptLineStyle;
};

/** Default look: bold English (700), medium italic Vietnamese (500). */
export const DEFAULT_TRANSCRIPT_STYLE: TranscriptStyle = {
  en: {
    fontFamily: 'inter',
    fontWeight: 700,
    italic: false,
    sizePercent: 100,
  },
  vi: {
    fontFamily: 'inter',
    fontWeight: 500,
    italic: true,
    sizePercent: 100,
  },
};
Object.freeze(DEFAULT_TRANSCRIPT_STYLE.en);
Object.freeze(DEFAULT_TRANSCRIPT_STYLE.vi);
Object.freeze(DEFAULT_TRANSCRIPT_STYLE);

/** A fresh object so settings copies never share the nested style. */
export function createDefaultTranscriptStyle(): TranscriptStyle {
  return {
    en: { ...DEFAULT_TRANSCRIPT_STYLE.en },
    vi: { ...DEFAULT_TRANSCRIPT_STYLE.vi },
  };
}

function isTranscriptLineStyle(value: unknown): value is TranscriptLineStyle {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const line = value as Record<string, unknown>;
  return (
    isPageSubtitleFontFamily(line.fontFamily) &&
    isIntegerInRange(
      line.fontWeight,
      TRANSCRIPT_WEIGHT_MIN,
      TRANSCRIPT_WEIGHT_MAX,
    ) &&
    typeof line.italic === 'boolean' &&
    isNumberInRange(
      line.sizePercent,
      TRANSCRIPT_SIZE_MIN,
      TRANSCRIPT_SIZE_MAX,
    )
  );
}

export function isTranscriptStyle(value: unknown): value is TranscriptStyle {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const style = value as Record<string, unknown>;
  return (
    isTranscriptLineStyle(style.en) && isTranscriptLineStyle(style.vi)
  );
}

export function sameTranscriptStyle(
  left: TranscriptStyle,
  right: TranscriptStyle,
): boolean {
  return (
    sameTranscriptLine(left.en, right.en) &&
    sameTranscriptLine(left.vi, right.vi)
  );
}

function sameTranscriptLine(
  left: TranscriptLineStyle,
  right: TranscriptLineStyle,
): boolean {
  return (
    left.fontFamily === right.fontFamily &&
    left.fontWeight === right.fontWeight &&
    left.italic === right.italic &&
    left.sizePercent === right.sizePercent
  );
}

export type ResolvedTranscriptLineStyle = {
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  /** `sizePercent / 100`; the renderer multiplies its own base size. */
  sizeScale: number;
};

export type ResolvedTranscriptStyle = {
  en: ResolvedTranscriptLineStyle;
  vi: ResolvedTranscriptLineStyle;
};

export function resolveTranscriptStyle(
  style: TranscriptStyle,
): ResolvedTranscriptStyle {
  return {
    en: resolveTranscriptLine(style.en),
    vi: resolveTranscriptLine(style.vi),
  };
}

function resolveTranscriptLine(
  line: TranscriptLineStyle,
): ResolvedTranscriptLineStyle {
  return {
    fontFamily:
      PAGE_SUBTITLE_FONT_STACKS[line.fontFamily] ??
      PAGE_SUBTITLE_FONT_STACKS.inter,
    fontWeight: line.fontWeight,
    fontStyle: line.italic ? 'italic' : 'normal',
    sizeScale: line.sizePercent / 100,
  };
}

/**
 * Inline CSS for one transcript line. The base size matches the platform's
 * current text token (so 100% keeps the existing look) and `sizePercent`
 * scales it like the subtitle size control.
 */
export function transcriptLineCss(
  line: TranscriptLineStyle,
  basePx: number,
): {
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  fontSize: string;
} {
  const resolved = resolveTranscriptLine(line);
  const px = Math.round(basePx * resolved.sizeScale * 100) / 100;
  return {
    fontFamily: resolved.fontFamily,
    fontWeight: resolved.fontWeight,
    fontStyle: resolved.fontStyle,
    fontSize: `${px}px`,
  };
}

function isNumberInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

function isIntegerInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
  );
}
