/**
 * In-video subtitle overlay for mobile (owner request 2026-12-15).
 *
 * Mobile draws the current Xem sentence over the YouTube iframe with the
 * extension's in-video subtitle style (`Settings.pageSubtitleStyle`,
 * rendered through the shared `lib/page-subtitle-style` resolver). There
 * is no page-content script and no under-player row on mobile: the
 * overlay lives in the Player video wrapper and is visible only in Xem,
 * never in Nghe chép (hidden answers) or Luyện (the drill card shows the
 * target sentence), and hides while an ad is suspected or no sentence is
 * active. Pure view-model so visibility and resolved values are testable
 * without React or the DOM.
 */
import {
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
  resolvePageSubtitleStyle,
  type PageSubtitleResolvedTheme,
  type PageSubtitleStyle,
} from '@riff/lib/page-subtitle-style';

/**
 * Reference sizes at 100% `sizePercent` at a ~360px-wide video frame (and
 * the value the Settings preview uses). The live overlay scales adaptively
 * with its frame width so fullscreen, rotation and tablets grow up to the
 * extension's 28/20px ceiling while small landscape frames keep a legible
 * floor; `sizePercent` still multiplies the whole clamp.
 */
export const MOBILE_SUBTITLE_BASE_PX = { en: 12, vi: 10 } as const;

const MOBILE_SUBTITLE_RESPONSIVE = {
  en: {
    minPx: 10,
    preferredCqw: (MOBILE_SUBTITLE_BASE_PX.en / 360) * 100,
    maxPx: 28,
  },
  vi: {
    minPx: 8,
    preferredCqw: (MOBILE_SUBTITLE_BASE_PX.vi / 360) * 100,
    maxPx: 20,
  },
} as const;

function roundCss(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Container-query font size string (`cqw` against the video frame). */
export function mobileSubtitleFontSize(
  id: 'en' | 'vi',
  sizeScale: number,
): string {
  const { minPx, preferredCqw, maxPx } = MOBILE_SUBTITLE_RESPONSIVE[id];
  return `clamp(${roundCss(minPx * sizeScale)}px, ${roundCss(preferredCqw * sizeScale)}cqw, ${roundCss(maxPx * sizeScale)}px)`;
}

export type SubtitleOverlayLineStyle = {
  color: string;
  fontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  /** CSS font-size (container-query clamp, scaled by `sizePercent`). */
  fontSize: string;
  lineHeight: number;
  opacity: number;
  textShadow: string;
};

export type SubtitleOverlayView = {
  en: string;
  /** Resolved VI sentence; null hides the line (placeholder handled below). */
  vi: string | null;
  /** Reserve a blank VI line while translation is on but not ready yet. */
  reserveVi: boolean;
  enStyle: SubtitleOverlayLineStyle;
  viStyle: SubtitleOverlayLineStyle;
  background: string;
};

export type SubtitleOverlayInput = {
  /** `Settings.pageSubtitle` master switch. */
  enabled: boolean;
  /** Xem only: practice modes never show the overlay. */
  watching: boolean;
  adSuspected: boolean;
  /** Active segment text; null in gaps / before first / after last. */
  text: string | null;
  translation: string | null;
  /** `Settings.translationEnabled` — reserves the VI line while loading. */
  translationEnabled: boolean;
  style: PageSubtitleStyle;
  theme: PageSubtitleResolvedTheme;
};

export function resolveSubtitleOverlay(
  input: SubtitleOverlayInput,
): SubtitleOverlayView | null {
  if (!input.enabled || !input.watching || input.adSuspected) {
    return null;
  }
  const en = input.text?.trim() ?? '';
  if (en.length === 0) {
    return null;
  }
  const resolved = resolvePageSubtitleStyle(
    input.style,
    'in-video',
    input.theme,
  );
  const viText = input.translation?.trim() ?? '';
  const vi = viText.length > 0 ? viText : null;
  return {
    en,
    vi,
    reserveVi: vi === null && input.translationEnabled,
    enStyle: lineStyle(resolved.en, 'en'),
    viStyle: lineStyle(resolved.vi, 'vi'),
    background: resolved.background.background,
  };
}

function lineStyle(
  line: ReturnType<typeof resolvePageSubtitleStyle>['en'],
  id: 'en' | 'vi',
): SubtitleOverlayLineStyle {
  return {
    color: line.color,
    fontFamily: line.fontFamily,
    fontWeight: line.fontWeight,
    fontStyle: line.fontStyle,
    fontSize: mobileSubtitleFontSize(id, line.sizeScale),
    // Extension in-video overlay lines use line-height 1.35.
    lineHeight: 1.35,
    opacity: id === 'vi' ? PAGE_SUBTITLE_OVERLAY_VI_OPACITY : 1,
    textShadow: line.textShadow,
  };
}
