import { describe, expect, it } from 'vitest';

import { normalizeArticleUrl } from '@/state/reader-url';
import { READER_PRESETS } from '@/state/reader-presets';

/**
 * Preset destinations (#219, mobile spec §6.10) are locked literals:
 * each preset opens its publisher home/section directly in the article
 * WebView, so a changed URL must fail here first and be re-decided in
 * the spec, never drift silently in code.
 */
describe('READER_PRESETS (#219)', () => {
  it('locks the six fixed sources and their https destinations', () => {
    expect(READER_PRESETS).toEqual([
      {
        id: 'voa-learning-english',
        label: 'VOA Learning English',
        mark: 'VOA',
        url: 'https://learningenglish.voanews.com/',
      },
      {
        id: 'bbc-learning-english',
        label: 'BBC Learning English',
        mark: 'BBC',
        url: 'https://www.bbc.co.uk/learningenglish',
      },
      {
        id: 'guardian',
        label: 'Guardian',
        mark: 'G',
        url: 'https://www.theguardian.com/',
      },
      {
        id: 'tuoi-tre-news',
        label: 'Tuổi Trẻ News',
        mark: 'TT',
        url: 'https://tuoitrenews.vn/',
      },
      {
        id: 'vietnam-news',
        label: 'Vietnam News',
        mark: 'VN',
        url: 'https://vietnamnews.vn/',
      },
      {
        id: 'vnexpress-international',
        label: 'VnExpress International',
        mark: 'VnE',
        url: 'https://e.vnexpress.net/',
      },
    ]);
  });

  it('keeps every destination a distinct https homepage/section URL', () => {
    const urls = READER_PRESETS.map((preset) => preset.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      const parsed = new URL(url);
      expect(parsed.protocol).toBe('https:');
      expect(parsed.username).toBe('');
      expect(parsed.password).toBe('');
    }
  });

  it('keeps ids, labels and marks unique and non-empty for the grid', () => {
    for (const field of ['id', 'label', 'mark'] as const) {
      const values = READER_PRESETS.map((preset) => preset[field]);
      expect(new Set(values).size, field).toBe(values.length);
      for (const value of values) {
        expect(value.trim().length, field).toBeGreaterThan(0);
      }
    }
  });

  it('opens every preset through the existing article address rules unchanged', () => {
    for (const preset of READER_PRESETS) {
      expect(normalizeArticleUrl(preset.url), preset.id).toEqual({
        ok: true,
        url: preset.url,
      });
    }
  });
});
