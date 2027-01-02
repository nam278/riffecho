/**
 * External-subtitle overlay bottom position (#287/#288 follow-up).
 *
 * The setting is an integer percent 0–50 (step 1) of the video height; 0 keeps
 * the default bottom gap. Pure and Chrome-free so storage, background, content
 * script, preview and tests share the same clamp/validation/CSS value.
 */

export const EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN = 0;
export const EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX = 50;
export const EXTERNAL_SUBTITLE_BOTTOM_PERCENT_STEP = 1;

export function isExternalSubtitleBottomPercent(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN &&
    value <= EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX
  );
}

/** Invalid/missing values fall back to 0; fractional values round to the step. */
export function clampExternalSubtitleBottomPercent(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(
    EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX,
    Math.max(EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN, Math.round(value)),
  );
}

/** CSS `bottom` offset for a bar inside the video-height overlay. */
export function externalSubtitleBottomCss(percent: unknown): string {
  return `${clampExternalSubtitleBottomPercent(percent)}%`;
}

/** Inline custom property consumed by `.riff-external-subtitle__bar`. */
export function externalSubtitleOverlayStyle(percent: unknown): {
  '--riff-es-bottom': string;
} {
  return { '--riff-es-bottom': externalSubtitleBottomCss(percent) };
}
