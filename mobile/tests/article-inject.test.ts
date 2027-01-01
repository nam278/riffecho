// @vitest-environment happy-dom
/**
 * Injected article-page scripts (#218/#220, mobile spec §6.10): pure
 * TS string builders executed against a fixture article DOM. The
 * native plugin evaluates these strings in the article WebView;
 * tap-word/selection posts `{type:'wordTap', word}` through the
 * bridge and the paragraph probe posts
 * `{type:'paragraphs', paragraphs:[{index,text}]}` for later
 * per-paragraph actions (#221) — the probe never switches surfaces.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  buildCosmeticAdHideScript,
  buildParagraphActionsScript,
  buildParagraphProbeScript,
  buildParagraphSpeakStateScript,
  buildParagraphTranslationResultScript,
  buildTapWordScript,
  parseArticleParagraphs,
  parseParagraphAction,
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
  window.getSelection()?.removeAllRanges();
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

describe('selection lookup injection (#220)', () => {
  function selectText(start: number, end: number): void {
    const text = document.querySelector('p')?.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, end);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  }

  it('posts a selected phrase once, after the selection settles', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    runScript(buildTapWordScript());

    selectText(0, 20); // "Climate talks resume"
    // Trailing handle adjustments keep re-firing selectionchange;
    // the settle debounce must coalesce them into one post.
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(299);
    expect(posted).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(posted).toEqual([{ type: 'wordTap', word: 'Climate talks resume' }]);
  });

  it('posts nothing for an empty/collapsed selection', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    runScript(buildTapWordScript());

    window.getSelection()?.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(1000);

    expect(posted).toEqual([]);
  });

  it('posts nothing for a selection inside a link', () => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<p>Read the <a href="https://example.com/x">full story</a> now</p>';
    runScript(buildTapWordScript());

    const linkText = document.querySelector('a')?.firstChild as Text;
    const range = document.createRange();
    range.setStart(linkText, 0);
    range.setEnd(linkText, 4);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(1000);

    expect(posted).toEqual([]);
  });

  it('does not repost the same settled selection, but posts it again after a collapse', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<p>Climate talks resume today</p>';
    runScript(buildTapWordScript());

    selectText(0, 20);
    vi.advanceTimersByTime(300);
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(300);
    expect(posted).toEqual([{ type: 'wordTap', word: 'Climate talks resume' }]);

    window.getSelection()?.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(300);
    selectText(0, 20);
    vi.advanceTimersByTime(300);
    expect(posted).toEqual([
      { type: 'wordTap', word: 'Climate talks resume' },
      { type: 'wordTap', word: 'Climate talks resume' },
    ]);
  });
});

describe('paragraph probe injection', () => {
  it('posts trimmed paragraph texts in document order', () => {
    document.body.innerHTML =
      '<article><p>  First   paragraph\n text here. </p><p></p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphProbeScript());

    expect(posted).toEqual([
      { type: 'pageBackground', color: 'rgb(255, 255, 255)' },
      {
        type: 'paragraphs',
        paragraphs: [
          { index: 0, text: 'First paragraph text here.' },
          { index: 1, text: 'Second paragraph follows it.' },
        ],
      },
    ]);
  });

  it('posts only the few paragraphs of a homepage-like page (#220)', () => {
    const links = Array.from({ length: 25 }, (_, index) =>
      `<a href="https://example.com/story-${index}">A very important news headline here</a>`,
    ).join('');
    document.body.innerHTML = `<main><p>Short intro line.</p>${links}</main>`;
    runScript(buildParagraphProbeScript());

    expect(posted).toEqual([
      { type: 'pageBackground', color: 'rgb(255, 255, 255)' },
      {
        type: 'paragraphs',
        paragraphs: [{ index: 0, text: 'Short intro line.' }],
      },
    ]);
  });

  it('posts an empty list on a page without paragraphs', () => {
    document.body.innerHTML = '<div>No article body here.</div>';
    runScript(buildParagraphProbeScript());

    expect(posted).toEqual([
      { type: 'pageBackground', color: 'rgb(255, 255, 255)' },
      { type: 'paragraphs', paragraphs: [] },
    ]);
  });

  it('reports the page body background colour for the bottom strip', () => {
    document.body.style.backgroundColor = 'rgb(250, 246, 238)';
    document.body.innerHTML = '<article><p>One paragraph.</p></article>';
    runScript(buildParagraphProbeScript());

    expect(posted[0]).toEqual({
      type: 'pageBackground',
      color: 'rgb(250, 246, 238)',
    });
    document.body.style.backgroundColor = '';
  });
});

describe('paragraph Dịch buttons injection (#221)', () => {
  it('adds a Dịch button after each non-empty paragraph, in probe order', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p><p></p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphActionsScript());

    const buttons = [...document.querySelectorAll('button')];
    // Icon-only Dịch + loa (Nghe, #223) share the row under each
    // paragraph; the aria-label carries the action.
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Dịch đoạn này',
      'Nghe đoạn này',
      'Dịch đoạn này',
      'Nghe đoạn này',
    ]);
    // Each button sits in a row directly after its paragraph.
    const paragraphs = [...document.querySelectorAll('p')];
    expect(paragraphs[0]?.nextElementSibling?.contains(buttons[0])).toBe(true);
    expect(paragraphs[2]?.nextElementSibling?.contains(buttons[2])).toBe(true);

    buttons[2]?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 1,
        text: 'Second paragraph follows it.',
      },
    ]);
  });

  it('posts each button its own paragraph: first and middle taps keep their index/text (#221 fix)', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p>' +
      '<p>Third paragraph closes it.</p></article>';
    runScript(buildParagraphActionsScript());

    const buttons = [...document.querySelectorAll('button')];
    expect(buttons).toHaveLength(6);

    buttons[0]?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 0,
        text: 'First paragraph text here.',
      },
    ]);

    posted = [];
    buttons[2]?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 1,
        text: 'Second paragraph follows it.',
      },
    ]);
  });

  it('renders a compact icon chip via plain injected CSS (#221 restyle)', () => {
    document.body.innerHTML = '<p>Some paragraph text here.</p>';
    runScript(buildParagraphActionsScript());

    const style = document.querySelector('style')?.textContent ?? '';
    // Owner-requested compact icon-only deviation from the ≥44px target.
    expect(style).toContain('width:34px');
    expect(style).toContain('height:34px');
    expect(style).toContain('border-radius:8px');

    const button = document.querySelector('button');
    expect(button?.querySelector('svg')).not.toBeNull();
    expect(button?.textContent).toBe('');
    expect(button?.getAttribute('aria-label')).toBe('Dịch đoạn này');
  });

  it('adds no buttons on a page without paragraphs', () => {
    document.body.innerHTML = '<div>No article body here.</div>';
    runScript(buildParagraphActionsScript());

    expect(document.querySelectorAll('button')).toHaveLength(0);
    expect(posted).toEqual([]);
  });

  it('does not duplicate buttons when evaluated twice on the same DOM', () => {
    document.body.innerHTML = '<p>Paragraph text here.</p>';
    runScript(buildParagraphActionsScript());
    runScript(buildParagraphActionsScript());

    // Dịch + loa per paragraph, still exactly once each (#223).
    expect(document.querySelectorAll('button')).toHaveLength(2);
  });

  it('keeps indexes unique when a new paragraph is inserted before tagged ones on re-evaluation (#221)', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphActionsScript());

    // A new paragraph appears before the already-tagged ones; on
    // re-evaluation it must not reuse their indexes (0/1) — the
    // counter continues after the highest index already seen, and
    // the tagged paragraphs get no duplicate row.
    const article = document.querySelector('article') as Element;
    const inserted = document.createElement('p');
    inserted.textContent = 'Inserted lead paragraph.';
    article.insertBefore(inserted, article.firstChild);

    runScript(buildParagraphActionsScript());

    const paragraphs = [
      ...document.querySelectorAll('p[data-riffecho-index]'),
    ];
    const indexes = paragraphs.map((p) =>
      p.getAttribute('data-riffecho-index'),
    );
    expect(new Set(indexes).size).toBe(indexes.length);
    expect(indexes).toEqual(['2', '0', '1']);
    // Exactly one row per paragraph — none duplicated for the
    // already-tagged nodes — and the new row sits right after the
    // inserted paragraph.
    expect(document.querySelectorAll('.riffecho-dich-row')).toHaveLength(3);
    expect(document.querySelectorAll('button')).toHaveLength(6);
    expect(
      paragraphs[0]?.nextElementSibling?.classList.contains(
        'riffecho-dich-row',
      ),
    ).toBe(true);
    expect(
      paragraphs[0]?.nextElementSibling?.getAttribute(
        'data-riffecho-dich-row',
      ),
    ).toBe('2');

    // Each Dịch button still posts its own paragraph index/text.
    const rows = [...document.querySelectorAll('[data-riffecho-dich-row]')];
    rows[0]?.querySelector('button')?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 2,
        text: 'Inserted lead paragraph.',
      },
    ]);
    posted = [];
    rows[1]?.querySelector('button')?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 0,
        text: 'First paragraph text here.',
      },
    ]);
  });

  it('renders a translation result under the paragraph via the result script', () => {
    document.body.innerHTML = '<p>Paragraph text here.</p>';
    runScript(buildParagraphActionsScript());

    runScript(
      buildParagraphTranslationResultScript({
        index: 0,
        state: 'done',
        text: 'Bản dịch đoạn văn.',
      }),
    );

    const row = document.querySelector('[data-riffecho-dich-row="0"]');
    expect(row?.textContent).toContain('Bản dịch đoạn văn.');
    expect(
      row?.querySelector('.riffecho-dich-result')?.textContent,
    ).toBe('Bản dịch đoạn văn.');
  });

  it('marks the done state on the icon chip without adding a label (#221/#236 compact row)', () => {
    document.body.innerHTML = '<p>Paragraph text here.</p>';
    runScript(buildParagraphActionsScript());

    runScript(
      buildParagraphTranslationResultScript({
        index: 0,
        state: 'done',
        text: 'Bản dịch đoạn văn.',
      }),
    );

    const button = document.querySelector('button');
    expect(button?.textContent).toBe('');
    // The lucide chip icon must survive the state change.
    expect(button?.querySelector('svg')).not.toBeNull();
    expect(button?.getAttribute('data-translated')).toBe('true');
    expect(button?.getAttribute('aria-label')).toBe('Đã dịch đoạn này');
  });

  it('renders result text as text, never as markup', () => {
    document.body.innerHTML = '<p>Paragraph text here.</p>';
    runScript(buildParagraphActionsScript());

    runScript(
      buildParagraphTranslationResultScript({
        index: 0,
        state: 'done',
        text: '<img src=x onerror=alert(1)>',
      }),
    );

    const result = document.querySelector('.riffecho-dich-result');
    expect(result?.querySelector('img')).toBeNull();
    expect(result?.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});

describe('paragraph loa buttons injection (#223)', () => {
  it('adds a compact Nghe chip in the same row as Dịch, with volume-2 SVG and aria-label', () => {
    document.body.innerHTML = '<p>Some paragraph text here.</p>';
    runScript(buildParagraphActionsScript());

    const row = document.querySelector('[data-riffecho-dich-row="0"]');
    const loa = row?.querySelector('.riffecho-loa-btn');
    const dich = row?.querySelector('.riffecho-dich-btn');
    expect(dich).not.toBeNull();
    expect(loa).not.toBeNull();
    expect(loa?.textContent).toBe('');
    expect(loa?.getAttribute('aria-label')).toBe('Nghe đoạn này');
    expect(loa?.getAttribute('aria-pressed')).toBe('false');
    expect(loa?.querySelector('svg.riffecho-loa-icon')).not.toBeNull();
    expect(loa?.querySelector('svg.riffecho-loa-spinner')).not.toBeNull();
    // Same compact icon-only chip metrics as Dịch.
    const style = document.querySelector('style')?.textContent ?? '';
    expect(style).toContain('.riffecho-loa-btn');
    expect(style).toContain('width:34px');
    // Loading swaps the volume mark for a spinner; playing pulses.
    expect(style).toContain(
      '.riffecho-loa-btn[aria-busy="true"] .riffecho-loa-spinner',
    );
    expect(style).toContain('@keyframes riffecho-chip-spin');
    expect(style).toContain(
      '.riffecho-loa-btn[data-speaking="true"] .riffecho-loa-icon',
    );
  });

  it('posts each loa button its own paragraph: first and middle taps keep their index/text (#221 closure discipline)', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p>' +
      '<p>Third paragraph closes it.</p></article>';
    runScript(buildParagraphActionsScript());

    const loaButtons = [
      ...document.querySelectorAll<HTMLButtonElement>('.riffecho-loa-btn'),
    ];
    expect(loaButtons).toHaveLength(3);

    loaButtons[0]?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'speak',
        index: 0,
        text: 'First paragraph text here.',
      },
    ]);

    posted = [];
    loaButtons[1]?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'speak',
        index: 1,
        text: 'Second paragraph follows it.',
      },
    ]);
  });

  it('speaks the text captured at install, never a mutated DOM', () => {
    document.body.innerHTML = '<p>Original paragraph text.</p>';
    runScript(buildParagraphActionsScript());
    const paragraph = document.querySelector('p') as Element;
    paragraph.textContent = 'Mutated paragraph text.';

    document.querySelector<HTMLButtonElement>('.riffecho-loa-btn')?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'speak',
        index: 0,
        text: 'Original paragraph text.',
      },
    ]);
  });

  it('reflects host speak states: playing only on the active chip, loading stays enabled so a re-tap cancels, idle resets all', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphActionsScript());
    const loaButtons = [
      ...document.querySelectorAll<HTMLButtonElement>('.riffecho-loa-btn'),
    ];

    runScript(
      buildParagraphSpeakStateScript({ index: 1, state: 'playing' }),
    );
    expect(loaButtons[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(loaButtons[1]?.getAttribute('data-speaking')).toBe('true');
    expect(loaButtons[1]?.getAttribute('aria-label')).toBe('Dừng đọc đoạn này');
    expect(loaButtons[1]?.textContent).toBe('');
    expect(loaButtons[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(loaButtons[0]?.hasAttribute('data-speaking')).toBe(false);
    expect(loaButtons[0]?.textContent).toBe('');

    runScript(
      buildParagraphSpeakStateScript({ index: 0, state: 'loading' }),
    );
    const loading = loaButtons[0] as HTMLButtonElement;
    expect(loading.getAttribute('aria-pressed')).toBe('true');
    expect(loading.getAttribute('aria-busy')).toBe('true');
    expect(loading.querySelector('.riffecho-loa-spinner')).not.toBeNull();
    // Loading stays enabled: a re-tap cancels the in-flight AI
    // request instead of waiting out the TTS timeout (#223 fix).
    expect(loading.disabled).toBe(false);
    // The previously playing chip is back to idle.
    expect(loaButtons[1]?.getAttribute('aria-pressed')).toBe('false');
    expect(loaButtons[1]?.textContent).toBe('');
    expect(loaButtons[1]?.hasAttribute('data-speaking')).toBe(false);

    runScript(buildParagraphSpeakStateScript({ index: 0, state: 'idle' }));
    expect(loading.getAttribute('aria-pressed')).toBe('false');
    expect(loading.getAttribute('aria-busy')).toBe('false');
    expect(loading.disabled).toBe(false);
    expect(loading.textContent).toBe('');
    expect(loading.getAttribute('aria-label')).toBe('Nghe đoạn này');
    // Chip SVGs survive every state change.
    expect(loaButtons[0]?.querySelector('svg')).not.toBeNull();
    expect(loaButtons[1]?.querySelector('svg')).not.toBeNull();
  });

  it('adds no loa buttons on a page without paragraphs', () => {
    document.body.innerHTML = '<div>No article body here.</div>';
    runScript(buildParagraphActionsScript());

    expect(document.querySelectorAll('.riffecho-loa-btn')).toHaveLength(0);
  });
});

describe('paragraph explain chip injection (#236 reader surface)', () => {
  it('adds the icon-only explain chip between Dịch and Nghe when AI is configured', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphActionsScript({ explain: true }));

    const rows = [
      ...document.querySelectorAll('[data-riffecho-dich-row]'),
    ];
    expect(
      rows.map((row) =>
        [...row.querySelectorAll('button')].map((button) =>
          button.getAttribute('aria-label'),
        ),
      ),
    ).toEqual([
      ['Dịch đoạn này', 'Giải thích đoạn này', 'Nghe đoạn này'],
      ['Dịch đoạn này', 'Giải thích đoạn này', 'Nghe đoạn này'],
    ]);
    const explain = rows[1]?.querySelector<HTMLButtonElement>(
      '.riffecho-explain-btn',
    );
    expect(explain?.textContent).toBe('');
    expect(explain?.querySelector('svg')).not.toBeNull();
  });

  it('posts the paragraph captured at install for the explain tap', () => {
    document.body.innerHTML =
      '<article><p>First paragraph text here.</p>' +
      '<p>Second paragraph follows it.</p></article>';
    runScript(buildParagraphActionsScript({ explain: true }));

    const explain = document.querySelector<HTMLButtonElement>(
      '[data-riffecho-dich-row="1"] .riffecho-explain-btn',
    );
    explain?.click();

    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'explain',
        index: 1,
        text: 'Second paragraph follows it.',
      },
    ]);
  });

  it('omits the explain chip on a one-word paragraph', () => {
    document.body.innerHTML = '<p>Photo</p><p>Two words</p>';
    runScript(buildParagraphActionsScript({ explain: true }));

    expect(document.querySelectorAll('.riffecho-explain-btn')).toHaveLength(1);
    expect(
      document.querySelector(
        '[data-riffecho-dich-row="0"] .riffecho-explain-btn',
      ),
    ).toBeNull();
    expect(
      document.querySelector(
        '[data-riffecho-dich-row="1"] .riffecho-explain-btn',
      ),
    ).not.toBeNull();
  });

  it('omits the explain chip without the host AI-configured flag', () => {
    document.body.innerHTML = '<p>Some paragraph text here.</p>';
    runScript(buildParagraphActionsScript());
    expect(document.querySelectorAll('.riffecho-explain-btn')).toHaveLength(0);

    document.body.innerHTML = '<p>Some paragraph text here.</p>';
    runScript(buildParagraphActionsScript({ explain: false }));
    expect(document.querySelectorAll('.riffecho-explain-btn')).toHaveLength(0);
  });
});

describe('cosmetic ad hiding injection (#227)', () => {
  function displayOf(id: string): string {
    const el = document.getElementById(id);
    expect(el, `#${id} exists`).not.toBeNull();
    return window.getComputedStyle(el as Element).display;
  }

  // Legit article chrome whose names merely contain the letters
  // "ad": none of it may be hidden by the sheet (#227 selector
  // discipline — a missed ad is fine, hidden content is not).
  const LEGIT_IDS = [
    'lead',
    'photo',
    'site-header',
    'address-card',
    'load-more',
    'jw',
    'related',
    'plain-ins',
    'headline-trap',
    'advisory-box',
    'dich-row',
  ] as const;

  const LEGIT_FIXTURE = `
    <header class="site-header" id="site-header">News header</header>
    <article>
      <p id="lead">Climate talks resume today in the capital.</p>
      <img class="article-photo" id="photo" src="photo.jpg" alt="" />
      <p>Second paragraph of the story follows here.</p>
    </article>
    <div class="address-card" id="address-card">12 Example Street address</div>
    <div class="load-more-wrap" id="load-more">
      <button class="load-more" type="button">Load more</button>
    </div>
    <div class="jwplayer" id="jw">Video player</div>
    <aside class="related-articles" id="related">
      <a href="https://example.com/other">Related story</a>
    </aside>
    <p><ins id="plain-ins">inserted correction</ins></p>
    <div class="head-adline" id="headline-trap">Headline</div>
    <div id="advisory-box">Service advisory</div>
    <div class="riffecho-dich-row" id="dich-row" data-riffecho-dich-row="0">
      <button class="riffecho-dich-btn" type="button">Dịch</button>
    </div>`;

  it('hides ad blocks (ins/iframe/containers/sticky bar) and leaves the article untouched', () => {
    document.body.innerHTML = `
      ${LEGIT_FIXTURE}
      <ins class="adsbygoogle" id="adsense-ins"></ins>
      <div id="div-gpt-ad-123456-1"></div>
      <div data-ad-slot="slot-1" id="data-slot"></div>
      <div data-google-query-id="q1" id="gpt-query"></div>
      <iframe id="dc-frame" src="https://ad.doubleclick.net/ddm/activity" title="ad"></iframe>
      <iframe id="synd-frame" src="https://pagead2.googlesyndication.com/pagead/ads?client=ca-pub-1" title="ad"></iframe>
      <iframe id="google_ads_frame1" src="https://example.com/frame" title="ad"></iframe>
      <iframe id="amzn-frame" src="https://s.amazon-adsystem.com/iu3?" title="ad"></iframe>
      <div class="sticky-ad-bar" id="sticky-bar">Advertisement</div>
      <div class="article-ad-slot" id="in-article-ad"></div>
      <div class="ad" id="bare-ad"></div>
      <div class="advertisement" id="advertisement-box"></div>
      <div id="taboola-below-article-thumbnails"></div>
      <amp-ad id="amp-ad-el"></amp-ad>`;
    // Note: happy-dom logs a (harmless) iframe-load warning for
    // the connected ad iframes above; the elements still parse.
    runScript(buildCosmeticAdHideScript());

    for (const id of [
      'adsense-ins',
      'div-gpt-ad-123456-1',
      'data-slot',
      'gpt-query',
      'dc-frame',
      'synd-frame',
      'google_ads_frame1',
      'amzn-frame',
      'sticky-bar',
      'in-article-ad',
      'bare-ad',
      'advertisement-box',
      'taboola-below-article-thumbnails',
      'amp-ad-el',
    ]) {
      expect(displayOf(id), `#${id} hidden`).toBe('none');
    }
    for (const id of LEGIT_IDS) {
      expect(displayOf(id), `#${id} visible`).not.toBe('none');
    }
  });

  it('hides nothing on a page without ads', () => {
    document.body.innerHTML = LEGIT_FIXTURE;
    runScript(buildCosmeticAdHideScript());

    for (const id of LEGIT_IDS) {
      expect(displayOf(id), `#${id} visible`).not.toBe('none');
    }
    // The only display:none element in the document must be none at all.
    const hidden = [...document.querySelectorAll('body *')].filter(
      (el) => window.getComputedStyle(el).display === 'none',
    );
    expect(hidden).toEqual([]);
  });

  it('injects the sheet once even when evaluated twice', () => {
    document.body.innerHTML = '<div class="ad-container" id="slot"></div><p>Text.</p>';
    runScript(buildCosmeticAdHideScript());
    runScript(buildCosmeticAdHideScript());

    expect(document.querySelectorAll('#riffecho-cosmetic-ad-style')).toHaveLength(1);
    expect(displayOf('slot')).toBe('none');
  });

  it('keeps tap-word, selection and Dịch buttons working under the sheet', () => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<article><p>Climate talks resume today</p></article>' +
      '<div class="ad-container" id="slot"></div>';
    runScript(buildCosmeticAdHideScript());
    expect(displayOf('slot')).toBe('none');

    // Dịch buttons still install and post (#221 regression).
    runScript(buildParagraphActionsScript());
    const button = document.querySelector('button');
    expect(button).not.toBeNull();
    expect(window.getComputedStyle(button as Element).display).not.toBe('none');
    button?.click();
    expect(posted).toEqual([
      {
        type: 'paragraphAction',
        action: 'translate',
        index: 0,
        text: 'Climate talks resume today',
      },
    ]);
    posted = [];

    // Tap-word still posts. Installing the tap script here keeps
    // this test self-contained instead of relying on earlier tests
    // in the file; the install guard makes it a no-op in full runs.
    runScript(buildTapWordScript());
    const paragraph = document.querySelector('p') as Element;
    dispatchPointer(paragraph, 'pointerdown', 105, 10);
    dispatchPointer(paragraph, 'pointerup', 105, 10);
    expect(posted).toEqual([{ type: 'wordTap', word: 'talks' }]);
    posted = [];

    // Settled selection still posts.
    const text = paragraph.firstChild as Text;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 20);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    vi.advanceTimersByTime(300);
    expect(posted).toEqual([{ type: 'wordTap', word: 'Climate talks resume' }]);
  });
});

describe('parseParagraphAction', () => {
  it('accepts a translate action with a valid index and text', () => {
    expect(
      parseParagraphAction({
        action: 'translate',
        index: 2,
        text: '  Some paragraph. ',
      }),
    ).toEqual({ action: 'translate', index: 2, text: 'Some paragraph.' });
  });

  it('accepts a speak action with a valid index and text (#223)', () => {
    expect(
      parseParagraphAction({
        action: 'speak',
        index: 1,
        text: '  Listen to this paragraph. ',
      }),
    ).toEqual({ action: 'speak', index: 1, text: 'Listen to this paragraph.' });
  });

  it('accepts an explain action with a valid index and text (#236 reader)', () => {
    expect(
      parseParagraphAction({
        action: 'explain',
        index: 3,
        text: '  Explain this paragraph. ',
      }),
    ).toEqual({
      action: 'explain',
      index: 3,
      text: 'Explain this paragraph.',
    });
  });

  it('rejects junk payloads', () => {
    expect(parseParagraphAction(null)).toBeNull();
    expect(parseParagraphAction('translate')).toBeNull();
    expect(
      parseParagraphAction({ action: 'delete', index: 0, text: 'x' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'speak', index: 0, text: '  ' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'speak', index: -1, text: 'x' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'translate', index: -1, text: 'x' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'translate', index: 1.5, text: 'x' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'translate', index: '0', text: 'x' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'translate', index: 0, text: '  ' }),
    ).toBeNull();
    expect(
      parseParagraphAction({ action: 'translate', index: 0 }),
    ).toBeNull();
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
