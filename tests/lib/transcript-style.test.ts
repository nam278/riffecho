import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TRANSCRIPT_STYLE,
  createDefaultTranscriptStyle,
  isTranscriptStyle,
  resolveTranscriptStyle,
  sameTranscriptStyle,
  transcriptLineCss,
  type TranscriptStyle,
} from '@/lib/transcript-style';
import {
  TRANSCRIPT_RESET_ALL_HINT,
  patchTranscriptLine,
  resetTranscriptLine,
  resetTranscriptStyle,
  transcriptLineSummary,
} from '@/lib/transcript-settings';

describe('transcript style defaults', () => {
  it('keeps bold EN and medium italic VI at 100% Inter', () => {
    expect(DEFAULT_TRANSCRIPT_STYLE).toEqual({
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
    });
  });

  it('returns fresh nested objects', () => {
    const first = createDefaultTranscriptStyle();
    const second = createDefaultTranscriptStyle();
    expect(first).not.toBe(second);
    expect(first.en).not.toBe(second.en);
    first.en.fontWeight = 900;
    expect(second.en.fontWeight).toBe(700);
  });
});

describe('resolveTranscriptStyle', () => {
  it('resolves font stacks, weight, slant and size scale', () => {
    const custom: TranscriptStyle = {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: true,
        sizePercent: 125,
      },
      vi: {
        fontFamily: 'nunito',
        fontWeight: 400,
        italic: false,
        sizePercent: 90,
      },
    };
    const resolved = resolveTranscriptStyle(custom);
    expect(resolved.en.fontFamily).toContain('Georgia');
    expect(resolved.en.fontWeight).toBe(800);
    expect(resolved.en.fontStyle).toBe('italic');
    expect(resolved.en.sizeScale).toBe(1.25);
    expect(resolved.vi.fontFamily).toContain('Nunito');
    expect(resolved.vi.fontStyle).toBe('normal');
    expect(resolved.vi.sizeScale).toBe(0.9);
  });

  it('scales the caller base size and keeps inline default clean', () => {
    const line = createDefaultTranscriptStyle().en;
    expect(transcriptLineCss(line, 14)).toMatchObject({
      fontWeight: 700,
      fontStyle: 'normal',
      fontSize: '14px',
    });

    const custom = { ...line, fontWeight: 900, italic: true, sizePercent: 125 };
    const css = transcriptLineCss(custom, 14);
    expect(css.fontWeight).toBe(900);
    expect(css.fontStyle).toBe('italic');
    expect(css.fontSize).toBe('17.5px');
    expect(css.fontFamily).toContain('Inter');
  });
});

describe('transcript style guards', () => {
  it('accepts the default and rejects out-of-bounds or malformed input', () => {
    expect(isTranscriptStyle(createDefaultTranscriptStyle())).toBe(true);
    expect(isTranscriptStyle(null)).toBe(false);
    expect(isTranscriptStyle({ en: createDefaultTranscriptStyle().en })).toBe(
      false,
    );
    const base = createDefaultTranscriptStyle();
    expect(
      isTranscriptStyle({ ...base, en: { ...base.en, fontWeight: 950 } }),
    ).toBe(false);
    expect(
      isTranscriptStyle({ ...base, vi: { ...base.vi, sizePercent: 50 } }),
    ).toBe(false);
    expect(
      isTranscriptStyle({ ...base, vi: { ...base.vi, fontFamily: 'comic' } }),
    ).toBe(false);
  });

  it('compares both lines', () => {
    const a = createDefaultTranscriptStyle();
    const b = createDefaultTranscriptStyle();
    expect(sameTranscriptStyle(a, b)).toBe(true);
    b.vi.italic = false;
    expect(sameTranscriptStyle(a, b)).toBe(false);
  });
});

describe('transcript style patches', () => {
  it('patches one line, clamps values and preserves the sibling', () => {
    const base = createDefaultTranscriptStyle();
    const next = patchTranscriptLine(base, 'en', {
      fontFamily: 'mono',
      fontWeight: 999,
      italic: true,
      sizePercent: 999,
    });
    expect(next.en).toEqual({
      fontFamily: 'mono',
      fontWeight: 900,
      italic: true,
      sizePercent: 160,
    });
    expect(next.vi).toBe(base.vi);

    const clampedLow = patchTranscriptLine(base, 'vi', {
      fontWeight: 100,
      sizePercent: 10,
    });
    expect(clampedLow.vi.fontWeight).toBe(300);
    expect(clampedLow.vi.sizePercent).toBe(75);

    const ignoredFont = patchTranscriptLine(base, 'vi', {
      fontFamily: 'unknown' as never,
    });
    expect(ignoredFont.vi.fontFamily).toBe('inter');
  });

  it('summarizes the collapsed card line', () => {
    expect(transcriptLineSummary(createDefaultTranscriptStyle().en)).toBe(
      'Inter · 700 · Thường · 100%',
    );
    expect(transcriptLineSummary(createDefaultTranscriptStyle().vi)).toBe(
      'Inter · 500 · Nghiêng · 100%',
    );
  });

  it('resets one line or both lines with fresh objects', () => {
    const custom = patchTranscriptLine(
      patchTranscriptLine(createDefaultTranscriptStyle(), 'en', {
        fontFamily: 'serif',
        sizePercent: 140,
      }),
      'vi',
      { fontWeight: 800, italic: false },
    );

    const enReset = resetTranscriptLine(custom, 'en');
    expect(enReset.en).toEqual(createDefaultTranscriptStyle().en);
    expect(enReset.vi).toBe(custom.vi);

    const all = resetTranscriptStyle();
    expect(all).toEqual(createDefaultTranscriptStyle());
    expect(all).not.toBe(custom);
    expect(all.en).not.toBe(custom.en);
    expect(all.vi).not.toBe(custom.vi);
    expect(TRANSCRIPT_RESET_ALL_HINT).toContain('mặc định');
  });
});
