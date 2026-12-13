import { describe, expect, it } from 'vitest';

import {
  articleUrlErrorCopy,
  isGoogleSearchPageUrl,
  normalizeArticleUrl,
  resolveOmniboxInput,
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

describe('resolveOmniboxInput (#220)', () => {
  it('opens a full-scheme address as an address', () => {
    expect(
      resolveOmniboxInput('https://www.voanews.com/a/learning-english/123'),
    ).toEqual({
      ok: true,
      kind: 'address',
      url: 'https://www.voanews.com/a/learning-english/123',
    });
  });

  it('opens a scheme-less domain/path as an address (existing rules)', () => {
    expect(resolveOmniboxInput('www.bbc.com/news/articles/c123')).toEqual({
      ok: true,
      kind: 'address',
      url: 'https://www.bbc.com/news/articles/c123',
    });
    expect(resolveOmniboxInput('voanews.com')).toEqual({
      ok: true,
      kind: 'address',
      url: 'https://voanews.com/',
    });
    expect(resolveOmniboxInput('localhost:51823/news')).toEqual({
      ok: true,
      kind: 'address',
      url: 'https://localhost:51823/news',
    });
  });

  it('trims surrounding whitespace before classifying', () => {
    expect(resolveOmniboxInput('  climate change  ')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=climate%20change',
    });
  });

  it('opens a single keyword as a Google search in the WebView', () => {
    expect(resolveOmniboxInput('climate')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=climate',
    });
    expect(resolveOmniboxInput('voa')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=voa',
    });
  });

  it('opens multi-word text as an encoded Google search query', () => {
    expect(resolveOmniboxInput('climate change news')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=climate%20change%20news',
    });
    expect(resolveOmniboxInput('football & climate?')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=football%20%26%20climate%3F',
    });
  });

  it('treats text with spaces as a query, not a broken address', () => {
    expect(resolveOmniboxInput('example.com/has space')).toEqual({
      ok: true,
      kind: 'search',
      url: 'https://www.google.com/search?q=example.com%2Fhas%20space',
    });
  });

  it('refuses non-http(s) schemes at the input instead of searching', () => {
    for (const input of [
      'ftp://example.com/file',
      'javascript:alert(1)',
      'data:text/html,<h1>x</h1>',
      'mailto:a@example.com',
    ]) {
      expect(resolveOmniboxInput(input), input).toEqual({
        ok: false,
        error: 'scheme',
      });
    }
  });

  it('refuses empty input at the input', () => {
    expect(resolveOmniboxInput('')).toEqual({ ok: false, error: 'empty' });
    expect(resolveOmniboxInput('   ')).toEqual({
      ok: false,
      error: 'empty',
    });
  });

  it('keeps an intended-but-malformed address as an input error, not a search', () => {
    expect(resolveOmniboxInput('https://user:pass@example.com/a')).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(resolveOmniboxInput('https://')).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

describe('isGoogleSearchPageUrl (#220)', () => {
  it('recognizes the Google search-results page the omnibox opens', () => {
    expect(
      isGoogleSearchPageUrl('https://www.google.com/search?q=climate'),
    ).toBe(true);
    expect(isGoogleSearchPageUrl('https://google.com/search?q=climate')).toBe(
      true,
    );
    expect(
      isGoogleSearchPageUrl('https://www.google.co.uk/search?q=climate'),
    ).toBe(true);
  });

  it('does not treat other Google or non-Google pages as search results', () => {
    for (const url of [
      'https://www.google.com/',
      'https://www.google.com/maps',
      'https://example.com/search?q=climate',
      'https://www.google.com.evil.com/search?q=climate',
      'https://www.voanews.com/a/learning-english/123',
      'not a url',
      '',
    ]) {
      expect(isGoogleSearchPageUrl(url), url).toBe(false);
    }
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
