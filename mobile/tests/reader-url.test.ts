import { describe, expect, it } from 'vitest';

import {
  articleUrlErrorCopy,
  normalizeArticleUrl,
} from '@/state/reader-url';

describe('normalizeArticleUrl (#218)', () => {
  it('keeps a full https article URL', () => {
    expect(normalizeArticleUrl('https://www.voanews.com/a/learning-english/123')).toEqual({
      ok: true,
      url: 'https://www.voanews.com/a/learning-english/123',
    });
  });

  it('keeps http and preserves path and query', () => {
    expect(
      normalizeArticleUrl('http://example.com/news/story?id=7&page=2'),
    ).toEqual({
      ok: true,
      url: 'http://example.com/news/story?id=7&page=2',
    });
  });

  it('adds https:// when the scheme is missing', () => {
    expect(normalizeArticleUrl('www.bbc.com/news/articles/c123')).toEqual({
      ok: true,
      url: 'https://www.bbc.com/news/articles/c123',
    });
    expect(normalizeArticleUrl('voanews.com')).toEqual({
      ok: true,
      url: 'https://voanews.com/',
    });
  });

  it('trims surrounding whitespace and accepts an uppercase scheme', () => {
    expect(normalizeArticleUrl('  HTTPS://Example.COM/News  ')).toEqual({
      ok: true,
      url: 'https://example.com/News',
    });
  });

  it('rejects non-http(s) schemes at the input', () => {
    for (const input of [
      'ftp://example.com/file',
      'javascript:alert(1)',
      'data:text/html,<h1>x</h1>',
      'mailto:a@example.com',
      'intent://example.com/#Intent;scheme=https;end',
    ]) {
      expect(normalizeArticleUrl(input), input).toEqual({
        ok: false,
        error: 'scheme',
      });
    }
  });

  it('rejects empty input', () => {
    expect(normalizeArticleUrl('')).toEqual({ ok: false, error: 'empty' });
    expect(normalizeArticleUrl('   ')).toEqual({ ok: false, error: 'empty' });
  });

  it('rejects text that is not an address', () => {
    for (const input of [
      'climate change news',
      'voa',
      'https://',
      'not a url at all',
      'example.com/has space',
    ]) {
      const result = normalizeArticleUrl(input);
      expect(result.ok, input).toBe(false);
      if (!result.ok) expect(result.error).toBe('invalid');
    }
  });

  it('rejects URLs carrying credentials', () => {
    expect(normalizeArticleUrl('https://user:pass@example.com/a')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });

  it('treats a host with a port as an address, not a scheme', () => {
    expect(normalizeArticleUrl('localhost:51823/news')).toEqual({
      ok: true,
      url: 'https://localhost:51823/news',
    });
  });
});

describe('articleUrlErrorCopy', () => {
  it('explains a refused scheme at the input', () => {
    expect(articleUrlErrorCopy('scheme')).toContain('http');
  });

  it('guides a malformed address with an example', () => {
    expect(articleUrlErrorCopy('invalid')).toContain('voanews.com');
    expect(articleUrlErrorCopy('empty')).toContain('link');
  });
});
