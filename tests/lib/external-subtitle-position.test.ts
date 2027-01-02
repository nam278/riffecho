import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX,
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN,
  EXTERNAL_SUBTITLE_BOTTOM_PERCENT_STEP,
  clampExternalSubtitleBottomPercent,
  externalSubtitleBottomCss,
  externalSubtitleOverlayStyle,
  isExternalSubtitleBottomPercent,
} from '@/lib/external-subtitle-position';

describe('external subtitle bottom position', () => {
  it('uses integer 0–50 step 1 with default 0', () => {
    expect(EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MIN).toBe(0);
    expect(EXTERNAL_SUBTITLE_BOTTOM_PERCENT_MAX).toBe(50);
    expect(EXTERNAL_SUBTITLE_BOTTOM_PERCENT_STEP).toBe(1);
    expect(clampExternalSubtitleBottomPercent(undefined)).toBe(0);
    expect(clampExternalSubtitleBottomPercent(null)).toBe(0);
    expect(clampExternalSubtitleBottomPercent('25')).toBe(0);
    expect(clampExternalSubtitleBottomPercent(Number.NaN)).toBe(0);
    expect(clampExternalSubtitleBottomPercent(-5)).toBe(0);
    expect(clampExternalSubtitleBottomPercent(12.6)).toBe(13);
    expect(clampExternalSubtitleBottomPercent(51)).toBe(50);
  });

  it('validates strictly for storage and message guards', () => {
    expect(isExternalSubtitleBottomPercent(0)).toBe(true);
    expect(isExternalSubtitleBottomPercent(25)).toBe(true);
    expect(isExternalSubtitleBottomPercent(50)).toBe(true);
    expect(isExternalSubtitleBottomPercent(-1)).toBe(false);
    expect(isExternalSubtitleBottomPercent(51)).toBe(false);
    expect(isExternalSubtitleBottomPercent(1.5)).toBe(false);
    expect(isExternalSubtitleBottomPercent('25')).toBe(false);
    expect(isExternalSubtitleBottomPercent(undefined)).toBe(false);
  });

  it('produces the overlay bar bottom CSS and custom property', () => {
    expect(externalSubtitleBottomCss(0)).toBe('0%');
    expect(externalSubtitleBottomCss(25)).toBe('25%');
    expect(externalSubtitleBottomCss(80)).toBe('50%');
    expect(externalSubtitleBottomCss(undefined)).toBe('0%');
    expect(externalSubtitleOverlayStyle(15)).toEqual({
      '--riff-es-bottom': '15%',
    });
    expect(externalSubtitleOverlayStyle(-3)).toEqual({
      '--riff-es-bottom': '0%',
    });
  });
});
