/**
 * In-video subtitle overlay for mobile (owner request 2026-12-15).
 *
 * Mobile draws the current Xem sentence with the extension's subtitle
 * style (`Settings.pageSubtitleStyle`, rendered through the shared
 * `lib/page-subtitle-style` resolver) in one of two surfaces chosen by
 * `Settings.pageSubtitleInVideo`: the in-video overlay over the YouTube
 * iframe, or the under-player row below it. There is no page-content
 * script. Both are visible only in Xem, never in Nghe chép (hidden
 * answers) or Luyện (the drill card shows the target sentence), and hide
 * while an ad is suspected or no sentence is active. Pure view-model so
 * visibility and resolved values are testable without React or the DOM.
 */
import {
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
  resolvePageSubtitleStyle,
  type PageSubtitleResolvedTheme,
  type PageSubtitleStyle,
  type PageSubtitleSurface,
  type ResolvedPageSubtitleStyle,
} from '@riff/lib/page-subtitle-style';

/**
 * Reference sizes at 100% `sizePercent` at a ~360px-wide video frame (and
 * the value the Settings preview uses). The live overlay scales adaptively
 * with its frame width so fullscreen, rotation and tablets grow up to the
 * extension's 28/20px ceiling while small landscape frames keep a legible
 * floor; `sizePercent` still multiplies the whole clamp.
 */
export const MOBILE_SUBTITLE_BASE_PX = { en: 16, vi: 13 } as const;

/** Below-video row base sizes: same 16/14 as the Xem transcript. */
export const MOBILE_BELOW_SUBTITLE_BASE_PX = { en: 16, vi: 14 } as const;

/** Extension row border fallback when the style has an auto background. */
const BELOW_BORDER_COLOR: Record<PageSubtitleResolvedTheme, string> = {
  light: 'rgba(0, 0, 0, 0.1)',
  dark: 'rgba(255, 255, 255, 0.16)',
};

/** The below-video row on mobile follows the app palette, not YouTube's. */
const APP_ROW_BACKGROUND = 'var(--background)';

function appRowBorder(theme: PageSubtitleResolvedTheme): string {
  return `color-mix(in oklab, var(--foreground) ${theme === 'dark' ? 16 : 10}%, transparent)`;
}

function appViColor(theme: PageSubtitleResolvedTheme): string {
  return `color-mix(in oklab, var(--foreground) ${theme === 'dark' ? 85 : 75}%, transparent)`;
}

/**
 * Mobile resolution of the shared subtitle style: the in-video overlay and
 * custom backgrounds keep the extension resolver byte-for-byte, while an
 * automatic below-video row uses the app's semantic tokens (background,
 * foreground, VI ink ratio and rule) so it matches the active skin.
 */
export function resolveMobilePageSubtitleStyle(
  style: PageSubtitleStyle,
  surface: PageSubtitleSurface,
  theme: PageSubtitleResolvedTheme,
): ResolvedPageSubtitleStyle {
  const resolved = resolvePageSubtitleStyle(style, surface, theme);
  if (surface !== 'below' || style.background.mode !== 'auto') {
    return resolved;
  }
  return {
    en: {
      ...resolved.en,
      color: style.en.color === 'auto' ? 'var(--foreground)' : resolved.en.color,
    },
    vi: {
      ...resolved.vi,
      color:
        style.vi.color === 'auto' ? appViColor(theme) : resolved.vi.color,
    },
    background: {
      ...resolved.background,
      background: APP_ROW_BACKGROUND,
      borderColor: appRowBorder(theme),
    },
  };
}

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
  surface: PageSubtitleSurface;
  en: string;
  /** Resolved VI sentence; null hides the line (placeholder handled below). */
  vi: string | null;
  /** Reserve a blank VI line while translation is on but not ready yet. */
  reserveVi: boolean;
  enStyle: SubtitleOverlayLineStyle;
  viStyle: SubtitleOverlayLineStyle;
  background: string;
  /** Bottom rule of the below-video row; null for a custom background or overlay. */
  borderColor: string | null;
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
  /** Defaults to the original in-video overlay. */
  surface?: PageSubtitleSurface;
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
  const surface = input.surface ?? 'in-video';
  const resolved = resolveMobilePageSubtitleStyle(
    input.style,
    surface,
    input.theme,
  );
  const viText = input.translation?.trim() ?? '';
  const vi = viText.length > 0 ? viText : null;
  return {
    surface,
    en,
    vi,
    reserveVi: vi === null && input.translationEnabled,
    enStyle: lineStyle(resolved.en, 'en', surface),
    viStyle: lineStyle(resolved.vi, 'vi', surface),
    background: resolved.background.background,
    borderColor:
      surface === 'below'
        ? resolved.background.borderColor === 'transparent'
          ? null
          : (resolved.background.borderColor ?? BELOW_BORDER_COLOR[input.theme])
        : null,
  };
}

function lineStyle(
  line: ReturnType<typeof resolvePageSubtitleStyle>['en'],
  id: 'en' | 'vi',
  surface: PageSubtitleSurface,
): SubtitleOverlayLineStyle {
  if (surface === 'below') {
    const px = MOBILE_BELOW_SUBTITLE_BASE_PX[id] * line.sizeScale;
    return {
      color: line.color,
      fontFamily: line.fontFamily,
      fontWeight: line.fontWeight,
      fontStyle: line.fontStyle,
      fontSize: `${roundCss(px)}px`,
      lineHeight: id === 'en' ? 1.45 : 1.4,
      opacity: 1,
      textShadow: line.textShadow,
    };
  }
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
