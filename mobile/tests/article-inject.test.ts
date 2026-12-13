// @vitest-environment happy-dom
/**
 * Injected article-page scripts (#218, mobile spec §6.10): pure TS
 * string builders executed against a fixture article DOM. The native
 * plugin evaluates these strings in the article WebView; tap-word
 * posts `{type:'wordTap', word}` through the bridge and the paragraph
 * probe posts `{type:'paragraphs', paragraphs:[{index,text}]}` used
 * for the reader-fallback decision (and later per-paragraph actions).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  articleFallbackReason,
  buildParagraphProbeScript,
  buildTapWordScript,
  MIN_ARTICLE_PARAGRAPHS,
  parseArticleParagraphs,
} from '@/state/article-inject';

type Posted = { type?: unknown; word?: unknown; paragraphs?: unknown };

let posted: Posted[];
let originalRect: typeof Range.prototype.getBoundingClientRect;

function runScript(script: string): void {
  // The builders target a WebView page global; run them with the
  // happy-dom window/document as the page surfaces.
  new Function('window', 'document', script)(window, document);
}

function dispatchPointer(
  target: Element,
  type: 'pointerdown' | 'pointerup' | 'pointercancel',
  clientX: number,
  clientY: number,
): void {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { clientX, clientY, pointerId: 1 });
  target.dispatchEvent(event);
}

/** Character i sits in a 10px cell on one line — deterministic geometry. */
function stubCharRects(): void {
  Range.prototype.getBoundingClientRect = function (
    this: Range,
  ): DOMRect {
    const left = this.startOffset * 10;
    return {
      x: left,
      y: 0,
      left,
      right: left + 10,
      top: 0,
      bottom: 20,
      width: 10,
      height: 20,
      toJSON: () => ({}),
    } as DOMRect;
  };
}

beforeEach(() => {
  posted = [];
  document.body.innerHTML = '';
  // No guard reset: the tap script installs once per page (document)
  // by design, and happy-dom keeps one document per test file — the
  // first runScript installs it, later ones must no-op.
  originalRect = Range.prototype.getBoundingClientRect;
  stubCharRects();
  (window as unknown as Record<string, unknown>).riffechoArticle = {
    postMessage: (raw: string) => {
      posted.push(JSON.parse(raw) as Posted);
    },
  };
});

afterEach(() => {
  Range.prototype.getBoundingClientRect = originalRect;
  vi.useRealTimers();
});

describe('tap-word injection', () => {
  it('posts the tapped word on a short tap', () => {
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    const paragraph = document.querySelector('p') as Element;
    runScript(buildTapWordScript());

    // "talks" starts at character 8, its middle is x=105.
    dispatchPointer(paragraph, 'pointerdown', 105, 10);
    dispatchPointer(paragraph, 'pointerup', 105, 10);

    expect(posted).toEqual([{ type: 'wordTap', word: 'talks' }]);
  });

  it('does not post when the finger travelled like a scroll', () => {
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    const paragraph = document.querySelector('p') as Element;
    runScript(buildTapWordScript());

    dispatchPointer(paragraph, 'pointerdown', 105, 10);
    dispatchPointer(paragraph, 'pointerup', 260, 10);

    expect(posted).toEqual([]);
  });

  it('does not hijack taps on links', () => {
    document.body.innerHTML =
      '<p>Read the <a href="https://example.com/x">full story</a> now</p>';
    const link = document.querySelector('a') as Element;
    runScript(buildTapWordScript());

    dispatchPointer(link, 'pointerdown', 105, 10);
    dispatchPointer(link, 'pointerup', 105, 10);

    expect(posted).toEqual([]);
  });

  it('installs once even when evaluated twice', () => {
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    const paragraph = document.querySelector('p') as Element;
    runScript(buildTapWordScript());
    runScript(buildTapWordScript());

    dispatchPointer(paragraph, 'pointerdown', 15, 10);
    dispatchPointer(paragraph, 'pointerup', 15, 10);

    expect(posted).toEqual([{ type: 'wordTap', word: 'Climate' }]);
  });

  it('posts a browser-cancelled drifted tap that did not scroll', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    const paragraph = document.querySelector('p') as Element;
    runScript(buildTapWordScript());

    dispatchPointer(paragraph, 'pointerdown', 105, 10);
    dispatchPointer(paragraph, 'pointercancel', 110, 12);
    vi.advanceTimersByTime(200);

    expect(posted).toEqual([{ type: 'wordTap', word: 'talks' }]);
  });

  it('drops a cancelled gesture when the page scrolled', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    const paragraph = document.querySelector('p') as Element;
    runScript(buildTapWordScript());

    dispatchPointer(paragraph, 'pointerdown', 105, 10);
    dispatchPointer(paragraph, 'pointercancel', 110, 12);
    const scrolling = document.scrollingElement;
    if (scrolling !== null) scrolling.scrollTop = 300;
    vi.advanceTimersByTime(200);

    expect(posted).toEqual([]);
  });
});

describe('paragraph probe injection', () => {
  it('posts trimmed paragraph texts in document order', () => {
    document.body.innerHTML =
      '<article><p>  First   paragraph\n text here. </p><p></p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphProbeScript());

    expect(posted).toEqual([
      {
        type: 'paragraphs',
        paragraphs: [
          { index: 0, text: 'First paragraph text here.' },
          { index: 1, text: 'Second paragraph follows it.' },
        ],
      },
    ]);
  });

  it('posts an empty list on a page without paragraphs', () => {
    document.body.innerHTML = '<div>No article body here.</div>';
    runScript(buildParagraphProbeScript());

    expect(posted).toEqual([{ type: 'paragraphs', paragraphs: [] }]);
  });
});

describe('parseArticleParagraphs', () => {
  it('keeps valid entries and reindexes them in order', () => {
    const parsed = parseArticleParagraphs({
      paragraphs: [
        { index: 4, text: '  Alpha body text. ' },
        { index: 'x', text: 'Beta body text.' },
        { text: '' },
        null,
        { index: 9, text: 'Gamma body text.' },
      ],
    });

    expect(parsed).toEqual([
      { index: 0, text: 'Alpha body text.' },
      { index: 1, text: 'Beta body text.' },
      { index: 2, text: 'Gamma body text.' },
    ]);
  });

  it('returns an empty list for junk payloads', () => {
    expect(parseArticleParagraphs(null)).toEqual([]);
    expect(parseArticleParagraphs('nope')).toEqual([]);
    expect(parseArticleParagraphs({ paragraphs: 'nope' })).toEqual([]);
  });
});

describe('articleFallbackReason', () => {
  it('falls back on a native load failure', () => {
    expect(
      articleFallbackReason({ loadFailed: true, paragraphCount: null }),
    ).toBe('load-failed');
    expect(
      articleFallbackReason({ loadFailed: true, paragraphCount: 9 }),
    ).toBe('load-failed');
  });

  it('falls back when the probe finds ~no paragraphs', () => {
    expect(
      articleFallbackReason({ loadFailed: false, paragraphCount: 0 }),
    ).toBe('probe-empty');
    expect(
      articleFallbackReason({
        loadFailed: false,
        paragraphCount: MIN_ARTICLE_PARAGRAPHS - 1,
      }),
    ).toBe('probe-empty');
  });

  it('keeps the original page when the probe is sufficient', () => {
    expect(
      articleFallbackReason({
        loadFailed: false,
        paragraphCount: MIN_ARTICLE_PARAGRAPHS,
      }),
    ).toBeNull();
    expect(
      articleFallbackReason({ loadFailed: false, paragraphCount: null }),
    ).toBeNull();
  });
});
