// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

import {
  createDefaultPageSubtitleStyle,
  type PageSubtitleStyle,
} from '@riff/lib/page-subtitle-style';

import {
  MOBILE_BELOW_SUBTITLE_BASE_PX,
  MOBILE_SUBTITLE_BASE_PX,
  mobileSetLineColorMode,
  mobileSubtitleBelowAutoHex,
  resolveSubtitleOverlay,
  type SubtitleOverlayInput,
} from '@/state/subtitle-overlay';

function baseInput(
  overrides: Partial<SubtitleOverlayInput> = {},
): SubtitleOverlayInput {
  return {
    enabled: true,
    watching: true,
    adSuspected: false,
    text: 'The early bird catches the worm.',
    translation: 'Chim dậy sớm bắt được sâu.',
    translationEnabled: true,
    style: createDefaultPageSubtitleStyle(),
    theme: 'dark',
    ...overrides,
  };
}

describe('resolveSubtitleOverlay visibility', () => {
  it('renders the active sentence in Xem when the master switch is on', () => {
    const view = resolveSubtitleOverlay(baseInput());
    expect(view?.en).toBe('The early bird catches the worm.');
    expect(view?.vi).toBe('Chim dậy sớm bắt được sâu.');
  });

  it('hides when the master switch is off', () => {
    expect(resolveSubtitleOverlay(baseInput({ enabled: false }))).toBeNull();
  });

  it('hides outside Xem (Nghe chép, Luyện) and during a suspected ad', () => {
    expect(resolveSubtitleOverlay(baseInput({ watching: false }))).toBeNull();
    expect(resolveSubtitleOverlay(baseInput({ adSuspected: true }))).toBeNull();
  });

  it('hides in gaps, before the first sentence and for empty transcripts', () => {
    expect(resolveSubtitleOverlay(baseInput({ text: null }))).toBeNull();
    expect(resolveSubtitleOverlay(baseInput({ text: '' }))).toBeNull();
    expect(
      resolveSubtitleOverlay(baseInput({ text: '   \n\t ' })),
    ).toBeNull();
  });
});

describe('resolveSubtitleOverlay translation line', () => {
  it('shows the VI line when a translation is available', () => {
    const view = resolveSubtitleOverlay(baseInput());
    expect(view?.vi).toBe('Chim dậy sớm bắt được sâu.');
    expect(view?.reserveVi).toBe(false);
  });

  it('reserves a blank VI line while translation is enabled but not ready', () => {
    expect(
      resolveSubtitleOverlay(baseInput({ translation: null }))?.reserveVi,
    ).toBe(true);
    expect(
      resolveSubtitleOverlay(baseInput({ translation: '  ' }))?.reserveVi,
    ).toBe(true);
    expect(
      resolveSubtitleOverlay(baseInput({ translation: null }))?.vi,
    ).toBeNull();
  });

  it('omits the VI line entirely when translation is off', () => {
    const view = resolveSubtitleOverlay(
      baseInput({ translation: null, translationEnabled: false }),
    );
    expect(view?.vi).toBeNull();
    expect(view?.reserveVi).toBe(false);
  });
});

describe('resolveSubtitleOverlay style', () => {
  it('uses the extension in-video defaults: white EN/VI, drop shadow, transparent background', () => {
    const view = resolveSubtitleOverlay(baseInput());
    expect(MOBILE_SUBTITLE_BASE_PX).toEqual({ en: 16, vi: 13 });
    expect(view?.enStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 700,
      fontStyle: 'normal',
      fontSize: 'clamp(10px, 4.444cqw, 28px)',
      lineHeight: 1.35,
      opacity: 1,
    });
    expect(view?.viStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 500,
      fontStyle: 'italic',
      fontSize: 'clamp(8px, 3.611cqw, 20px)',
      lineHeight: 1.35,
      opacity: 0.85,
    });
    expect(view?.enStyle.textShadow).toContain('rgba(0, 0, 0,');
    expect(view?.background).toBe('transparent');
  });

  it('applies custom line and background settings shared with extension', () => {
    const style: PageSubtitleStyle = {
      en: {
        fontFamily: 'nunito',
        fontWeight: 800,
        italic: true,
        color: '#ffcc00',
        sizePercent: 150,
        shadow: 80,
        edge: 'outline',
      },
      vi: {
        fontFamily: 'bangers',
        fontWeight: 400,
        italic: false,
        color: 'auto',
        sizePercent: 80,
        shadow: 0,
        edge: 'none',
      },
      background: {
        mode: 'custom',
        color: '#112233',
        opacity: 50,
      },
    };
    const view = resolveSubtitleOverlay(baseInput({ style }));
    expect(view?.enStyle).toMatchObject({
      color: '#ffcc00',
      fontWeight: 800,
      fontStyle: 'italic',
      fontSize: 'clamp(15px, 6.667cqw, 42px)',
      opacity: 1,
    });
    expect(view?.enStyle.fontFamily).toContain('Nunito');
    expect(view?.viStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 'clamp(6.4px, 2.889cqw, 16px)',
      opacity: 0.85,
      textShadow: 'none',
    });
    expect(view?.viStyle.fontFamily).toContain('Bangers');
    expect(view?.background).toBe('rgba(17, 34, 51, 0.5)');
  });

  it('uses the same in-video auto colours regardless of theme', () => {
    const light = resolveSubtitleOverlay(baseInput({ theme: 'light' }));
    const dark = resolveSubtitleOverlay(baseInput({ theme: 'dark' }));
    expect(light?.enStyle.color).toBe('#ffffff');
    expect(dark?.enStyle.color).toBe('#ffffff');
  });
});

describe('resolveSubtitleOverlay below-video row', () => {
  it('follows the app theme tokens instead of YouTube row colors', () => {
    expect(MOBILE_BELOW_SUBTITLE_BASE_PX).toEqual({ en: 16, vi: 14 });
    const light = resolveSubtitleOverlay(
      baseInput({ surface: 'below', theme: 'light' }),
    );
    expect(light?.surface).toBe('below');
    expect(light?.enStyle).toMatchObject({
      color: 'var(--foreground)',
      fontWeight: 700,
      fontStyle: 'normal',
      fontSize: '16px',
      lineHeight: 1.45,
      opacity: 1,
      textShadow: 'none',
    });
    expect(light?.viStyle).toMatchObject({
      color: 'color-mix(in oklab, var(--foreground) 75%, transparent)',
      fontWeight: 500,
      fontStyle: 'italic',
      fontSize: '14px',
      lineHeight: 1.4,
      opacity: 1,
    });
    expect(light?.background).toBe('var(--background)');
    expect(light?.borderColor).toBe(
      'color-mix(in oklab, var(--foreground) 10%, transparent)',
    );

    const dark = resolveSubtitleOverlay(
      baseInput({ surface: 'below', theme: 'dark' }),
    );
    expect(dark?.enStyle.color).toBe('var(--foreground)');
    expect(dark?.viStyle.color).toBe(
      'color-mix(in oklab, var(--foreground) 85%, transparent)',
    );
    expect(dark?.background).toBe('var(--background)');
    expect(dark?.borderColor).toBe(
      'color-mix(in oklab, var(--foreground) 16%, transparent)',
    );
  });

  it('keeps explicit line colours and custom backgrounds from the shared style', () => {
    const explicit: PageSubtitleStyle = {
      ...createDefaultPageSubtitleStyle(),
      en: { ...createDefaultPageSubtitleStyle().en, color: '#ffcc00' },
      vi: { ...createDefaultPageSubtitleStyle().vi, color: '#00aaff' },
    };
    const colored = resolveSubtitleOverlay(
      baseInput({ surface: 'below', style: explicit, theme: 'light' }),
    );
    expect(colored?.enStyle.color).toBe('#ffcc00');
    expect(colored?.viStyle.color).toBe('#00aaff');
    expect(colored?.background).toBe('var(--background)');
  });

  it('applies size scaling and custom background on the row', () => {
    const style: PageSubtitleStyle = {
      ...createDefaultPageSubtitleStyle(),
      en: {
        ...createDefaultPageSubtitleStyle().en,
        sizePercent: 150,
        color: 'auto',
      },
      vi: {
        ...createDefaultPageSubtitleStyle().vi,
        sizePercent: 75,
        color: 'auto',
      },
      background: { mode: 'custom', color: '#112233', opacity: 50 },
    };
    const view = resolveSubtitleOverlay(
      baseInput({ surface: 'below', style, theme: 'light' }),
    );
    expect(view?.enStyle.fontSize).toBe('24px');
    expect(view?.viStyle.fontSize).toBe('10.5px');
    expect(view?.enStyle.color).toBe('#ffffff');
    expect(view?.viStyle.color).toBe('#ffffff');
    expect(view?.background).toBe('rgba(17, 34, 51, 0.5)');
    expect(view?.borderColor).toBeNull();
  });

  it('keeps the same Xem-only visibility as the overlay', () => {
    expect(
      resolveSubtitleOverlay(baseInput({ surface: 'below', watching: false })),
    ).toBeNull();
    expect(
      resolveSubtitleOverlay(baseInput({ surface: 'below', enabled: false })),
    ).toBeNull();
    expect(
      resolveSubtitleOverlay(baseInput({ surface: 'below', adSuspected: true })),
    ).toBeNull();
  });
});

describe('mobile below-video auto colour seed', () => {
  const fallback = {
    enLight: '#0d1014',
    viLight: '#494a4a',
    enDark: '#f7f5ee',
    viDark: '#d4d2cd',
  };

  it('resolves concrete app ink, not the extension YouTube row colours', () => {
    expect(mobileSubtitleBelowAutoHex('en', 'light')).toBe(fallback.enLight);
    expect(mobileSubtitleBelowAutoHex('vi', 'light')).toBe(fallback.viLight);
    expect(mobileSubtitleBelowAutoHex('en', 'dark')).toBe(fallback.enDark);
    expect(mobileSubtitleBelowAutoHex('vi', 'dark')).toBe(fallback.viDark);
    expect(mobileSubtitleBelowAutoHex('en', 'light')).not.toBe('#0f0f0f');
    expect(mobileSubtitleBelowAutoHex('en', 'dark')).not.toBe('#f1f1f1');
  });

  it('seeds the Settings custom colour from the app colour on auto → custom', () => {
    const light = createDefaultPageSubtitleStyle();
    const seededEn = mobileSetLineColorMode(
      light,
      'en',
      'custom',
      'below',
      'light',
    );
    expect(seededEn.en.color).toBe(fallback.enLight);
    expect(seededEn.en.color).not.toBe('#0f0f0f');
    const seededVi = mobileSetLineColorMode(
      light,
      'vi',
      'custom',
      'below',
      'light',
    );
    expect(seededVi.vi.color).toBe(fallback.viLight);
    expect(seededVi.vi.color).not.toBe('#4b4b4b');

    const darkSeeded = mobileSetLineColorMode(
      light,
      'en',
      'custom',
      'below',
      'dark',
    );
    expect(darkSeeded.en.color).toBe(fallback.enDark);
    expect(darkSeeded.en.color).not.toBe('#f1f1f1');

    // Custom → auto stores auto again; in-video and custom backgrounds keep
    // the shared resolver's white seed.
    expect(
      mobileSetLineColorMode(seededEn, 'en', 'auto', 'below', 'light').en
        .color,
    ).toBe('auto');
    expect(
      mobileSetLineColorMode(light, 'en', 'custom', 'in-video', 'light').en
        .color,
    ).toBe('#ffffff');
    const customBg: PageSubtitleStyle = {
      ...light,
      background: { mode: 'custom', color: '#112233', opacity: 60 },
    };
    expect(
      mobileSetLineColorMode(customBg, 'en', 'custom', 'below', 'light').en
        .color,
    ).toBe('#ffffff');
  });

  it('reads the active skin tokens from the document root when present', () => {
    const root = document.documentElement;
    root.style.setProperty('--foreground', '#336699');
    root.style.setProperty('--background', '#ffffff');
    try {
      expect(mobileSubtitleBelowAutoHex('en', 'light')).toBe('#336699');
      expect(mobileSubtitleBelowAutoHex('vi', 'light')).toBe('#668cb3');
    } finally {
      root.style.removeProperty('--foreground');
      root.style.removeProperty('--background');
    }
  });
});
