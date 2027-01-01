/**
 * In-video subtitle overlay for mobile (owner request 2026-12-15).
 *
 * Mobile draws the current Xem sentence with the extension's subtitle
 * style (`Settings.pageSubtitleStyle`, rendered through the shared
 * `lib/page-subtitle-style` resolver) in one of two surfaces chosen by
 * `Settings.pageSubtitleInVideo`: the in-video overlay over the YouTube
 * iframe, or the under-player row below it. The automatic under-player
 * row keeps a transparent background so the app theme surface (dot grid
 * and skin lines) shows through, with ink and rule following the app's
 * semantic tokens (`--foreground` and its mixes) rather than YouTube's
 * white/black row (owner 2027-01-02); the overlay and custom backgrounds
 * keep the shared resolver's output. There is no page-content script. Both are visible
 * only in Xem, never in Nghe chép (hidden answers) or Luyện (the drill
 * card shows the target sentence), and hide while an ad is suspected or
 * no sentence is active. Pure view-model so visibility and resolved
 * values are testable without React or the DOM (the one exception is
 * `mobileSubtitleBelowAutoHex`, which reads the live root tokens for the
 * Settings colour seed and falls back to the Sổ tay light values when no
 * DOM is available).
 */
import {
  PAGE_SUBTITLE_OVERLAY_VI_OPACITY,
  resolvePageSubtitleStyle,
  type PageSubtitleResolvedTheme,
  type PageSubtitleStyle,
  type PageSubtitleSurface,
  type ResolvedPageSubtitleStyle,
} from '@riff/lib/page-subtitle-style';
import {
  lineColorMode,
  patchLineStyle,
  setLineColorMode,
  type PageSubtitleCustomMode,
  type PageSubtitleLineId,
} from '@riff/lib/page-subtitle-settings';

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

/** The below-video row on mobile lets the app theme surface show through. */
const APP_ROW_BACKGROUND = 'transparent';

function appRowBorder(theme: PageSubtitleResolvedTheme): string {
  return `color-mix(in oklab, var(--foreground) ${theme === 'dark' ? 16 : 10}%, transparent)`;
}

function appViColor(theme: PageSubtitleResolvedTheme): string {
  return `color-mix(in oklab, var(--foreground) ${theme === 'dark' ? 85 : 75}%, transparent)`;
}

/**
 * Mobile resolution of the shared subtitle style: the in-video overlay and
 * custom backgrounds keep the extension resolver byte-for-byte, while an
 * automatic below-video row uses a transparent background (so the app
 * theme surface shows through) plus the app's foreground, VI ink ratio
 * and rule so it matches the active skin.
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

type Rgb = readonly [number, number, number];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function srgbEncode(value: number): number {
  const c = clamp01(value);
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((channel) => Math.round(clamp01(channel / 255) * 255).toString(16).padStart(2, '0'))
    .join('')}`;
}

function parseColorRgb(raw: string): Rgb | null {
  const value = raw.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value);
  if (hex !== null) {
    const digits =
      hex[1]!.length === 3
        ? [...hex[1]!].map((digit) => digit + digit).join('')
        : hex[1]!;
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16),
    ];
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgb !== null) {
    const parts = rgb[1]!.split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 3) {
      const read = (part: string): number | null => {
        const n = Number.parseFloat(part);
        if (!Number.isFinite(n)) return null;
        return part.endsWith('%') ? (n / 100) * 255 : n;
      };
      const r = read(parts[0]!);
      const g = read(parts[1]!);
      const b = read(parts[2]!);
      if (r !== null && g !== null && b !== null) return [r, g, b];
    }
  }
  const oklch = /^oklch\(([^)]+)\)$/.exec(value);
  if (oklch !== null) {
    const [main] = oklch[1]!.split('/');
    const parts = main!.trim().split(/\s+/);
    if (parts.length >= 3) {
      const readL = (part: string): number | null => {
        const n = Number.parseFloat(part);
        if (!Number.isFinite(n)) return null;
        return part.endsWith('%') ? n / 100 : n;
      };
      const L = readL(parts[0]!);
      const C = readL(parts[1]!);
      const H = Number.parseFloat(parts[2]!);
      if (L !== null && C !== null && Number.isFinite(H)) {
        const rad = (H * Math.PI) / 180;
        const a = C * Math.cos(rad);
        const b = C * Math.sin(rad);
        const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
        const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
        const s_ = L - 0.0894841775 * a - 1.291485548 * b;
        const l = l_ ** 3;
        const m = m_ ** 3;
        const s = s_ ** 3;
        const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
        const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
        const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
        return [
          srgbEncode(r) * 255,
          srgbEncode(g) * 255,
          srgbEncode(bl) * 255,
        ];
      }
    }
  }
  return null;
}

const FALLBACK_FOREGROUND: Record<PageSubtitleResolvedTheme, string> = {
  light: 'oklch(0.17 0.01 260)',
  dark: 'oklch(0.97 0.01 92)',
};
const FALLBACK_BACKGROUND: Record<PageSubtitleResolvedTheme, string> = {
  light: 'oklch(0.982 0.017 92)',
  dark: 'oklch(0.16 0.01 260)',
};

function readRootToken(name: string): string {
  if (typeof document === 'undefined') return '';
  const root = document.documentElement;
  if (root === null) return '';
  const computed =
    typeof getComputedStyle === 'function'
      ? getComputedStyle(root).getPropertyValue(name).trim()
      : '';
  return computed || root.style.getPropertyValue(name).trim();
}

/**
 * Concrete hex for an automatic below-video line, seeding the Settings
 * custom-colour control without a jump: `--foreground` (composited over
 * `--background` at the 75%/85% VI ink ratio) resolved from the active
 * skin/theme, with theme fallbacks when the DOM is unavailable.
 */
export function mobileSubtitleBelowAutoHex(
  line: 'en' | 'vi',
  theme: PageSubtitleResolvedTheme,
): string {
  const foregroundRaw = parseColorRgb(
    readRootToken('--foreground') || FALLBACK_FOREGROUND[theme],
  );
  const backgroundRaw = parseColorRgb(
    readRootToken('--background') || FALLBACK_BACKGROUND[theme],
  );
  const foreground: Rgb = foregroundRaw ?? [255, 255, 255];
  const background: Rgb = backgroundRaw ?? [0, 0, 0];
  if (line === 'en') return rgbToHex(foreground);
  const alpha = theme === 'dark' ? 0.85 : 0.75;
  return rgbToHex([
    foreground[0] * alpha + background[0] * (1 - alpha),
    foreground[1] * alpha + background[1] * (1 - alpha),
    foreground[2] * alpha + background[2] * (1 - alpha),
  ]);
}

/**
 * Settings' auto → custom colour flip on the mobile below-video row: seed
 * the concrete app colour currently rendered (`--foreground`, or its VI
 * mix over `--background`) instead of the extension's YouTube-row inks, so
 * the preview does not jump. Every other surface/background keeps the
 * shared `setLineColorMode` behavior.
 */
export function mobileSetLineColorMode(
  style: PageSubtitleStyle,
  line: PageSubtitleLineId,
  mode: PageSubtitleCustomMode,
  surface: PageSubtitleSurface,
  theme: PageSubtitleResolvedTheme,
): PageSubtitleStyle {
  if (lineColorMode(style[line]) === mode) return style;
  if (
    mode === 'custom' &&
    surface === 'below' &&
    style.background.mode === 'auto' &&
    style[line].color === 'auto'
  ) {
    return patchLineStyle(style, line, {
      color: mobileSubtitleBelowAutoHex(line, theme),
    });
  }
  return setLineColorMode(style, line, mode, surface, theme);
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
      surface === 'below' &&
      resolved.background.borderColor !== null &&
      resolved.background.borderColor !== 'transparent'
        ? resolved.background.borderColor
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
