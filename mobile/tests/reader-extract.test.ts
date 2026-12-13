// @vitest-environment happy-dom
/**
 * Reader fallback extraction (#218, mobile spec §6.10): when the
 * original page fails to load or the paragraph probe comes back
 * ~empty, the article HTML fetched via native HTTP is reduced to
 * title + paragraphs + images. Paywall/empty HTML yields null so the
 * host can show the both-surfaces-failed state instead.
 */
import { describe, expect, it } from 'vitest';

import {
  extractReaderArticle,
  loadReaderArticle,
} from '@/state/reader-extract';

const LONG_1 =
  'The city council voted on Tuesday to expand the bus network across the northern suburbs.';
const LONG_2 =
  'Residents who attended the hearing said the new routes would cut their daily commute by half.';
const LONG_3 =
  'Officials said the first wave of changes begins next month, with more lines following later.';

describe('extractReaderArticle', () => {
  it('extracts title, paragraphs and images from an article page', () => {
    const html = `<!doctype html><html><head><title>News Room | Example News</title></head>
      <body>
        <nav><p>Menu</p></nav>
        <article>
          <h1>City Expands Bus Network</h1>
          <img src="/images/bus.jpg" alt="A city bus at dawn">
          <p>${LONG_1}</p>
          <p>  ${LONG_2}  </p>
          <img src="/images/bus.jpg" alt="duplicate">
          <p>${LONG_3}</p>
        </article>
        <footer><p>Copyright Example News, all rights reserved.</p></footer>
      </body></html>`;

    const article = extractReaderArticle(
      html,
      'https://example.com/news/city-bus',
    );

    expect(article).toEqual({
      title: 'City Expands Bus Network',
      paragraphs: [LONG_1, LONG_2, LONG_3],
      images: [
        { src: 'https://example.com/images/bus.jpg', alt: 'A city bus at dawn' },
      ],
    });
  });

  it('falls back to the document title and body paragraphs without an article element', () => {
    const html = `<html><head><title>Plain Story - Wire</title></head><body>
      <p>${LONG_1}</p><p>${LONG_2}</p></body></html>`;

    const article = extractReaderArticle(html, 'https://wire.example/a/1');

    expect(article?.title).toBe('Plain Story - Wire');
    expect(article?.paragraphs).toEqual([LONG_1, LONG_2]);
    expect(article?.images).toEqual([]);
  });

  it('returns null for paywall shells and empty HTML', () => {
    const paywall = `<html><head><title>Subscribe</title></head><body>
      <h1>Subscribe to continue</h1><p>Subscribe now.</p></body></html>`;
    expect(extractReaderArticle(paywall, 'https://example.com/x')).toBeNull();
    expect(extractReaderArticle('', 'https://example.com/x')).toBeNull();
    expect(
      extractReaderArticle(
        '<html><body><div>Just a moment…</div></body></html>',
        'https://example.com/x',
      ),
    ).toBeNull();
  });
});

describe('loadReaderArticle', () => {
  const okHtml = `<html><body><h1>Loaded Story</h1><p>${LONG_1}</p><p>${LONG_2}</p></body></html>`;

  it('fetches and extracts on a 2xx response', async () => {
    const article = await loadReaderArticle({
      url: 'https://example.com/story',
      fetchImpl: async () => new Response(okHtml, { status: 200 }),
    });

    expect(article?.title).toBe('Loaded Story');
    expect(article?.paragraphs).toEqual([LONG_1, LONG_2]);
  });

  it('returns null on a non-2xx response', async () => {
    const article = await loadReaderArticle({
      url: 'https://example.com/paywall',
      fetchImpl: async () => new Response('Forbidden', { status: 403 }),
    });

    expect(article).toBeNull();
  });

  it('returns null when the fetch throws', async () => {
    const article = await loadReaderArticle({
      url: 'https://example.com/down',
      fetchImpl: async () => {
        throw new Error('network down');
      },
    });

    expect(article).toBeNull();
  });
});
