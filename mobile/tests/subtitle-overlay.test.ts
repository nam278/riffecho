import { describe, expect, it } from 'vitest';

import {
  createDefaultPageSubtitleStyle,
  type PageSubtitleStyle,
} from '@riff/lib/page-subtitle-style';

import {
  MOBILE_SUBTITLE_BASE_PX,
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
    expect(MOBILE_SUBTITLE_BASE_PX).toEqual({ en: 12, vi: 10 });
    expect(view?.enStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 500,
      fontStyle: 'normal',
      fontSize: 'clamp(10px, 3.333cqw, 28px)',
      lineHeight: 1.35,
      opacity: 1,
    });
    expect(view?.viStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 400,
      fontStyle: 'italic',
      fontSize: 'clamp(8px, 2.778cqw, 20px)',
      lineHeight: 1.35,
      opacity: 0.92,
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
      fontSize: 'clamp(15px, 5cqw, 42px)',
      opacity: 1,
    });
    expect(view?.enStyle.fontFamily).toContain('Nunito');
    expect(view?.viStyle).toMatchObject({
      color: '#ffffff',
      fontWeight: 400,
      fontStyle: 'normal',
      fontSize: 'clamp(6.4px, 2.222cqw, 16px)',
      opacity: 0.92,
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
