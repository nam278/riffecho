// @vitest-environment happy-dom
/**
 * SentenceList rows (#210): row text is inert — clicking it never plays;
 * only the per-row Phát button calls onPlay. Concealed (Nghe chép) rows
 * keep the button too while rendering no English text.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SentenceList, transcriptRowClass } from '@/screens/SentenceList';
import type { TranscriptStyle } from '@riff/lib/transcript-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const segments = [
  { id: 's1', startMs: 0, endMs: 4000, text: 'first hidden sentence' },
  { id: 's2', startMs: 4000, endMs: 9000, text: 'second secret sentence' },
];

async function renderList(
  concealed: boolean,
  onPlay: (i: number) => void,
  transcriptStyle?: TranscriptStyle,
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(SentenceList, {
        concealed,
        currentIndex: 0,
        onPlay,
        segments,
        transcriptStyle,
      }),
    );
  });
  return container;
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('SentenceList Phát button (#210)', () => {
  it('row text click does not play; the Phát button plays its row', async () => {
    const onPlay = vi.fn();
    const container = await renderList(false, onPlay);
    const rowText = [...container.querySelectorAll('span')].find((n) =>
      n.textContent?.includes('second secret sentence'),
    );
    expect(rowText).not.toBeUndefined();
    await act(async () => {
      rowText?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onPlay).not.toHaveBeenCalled();
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Phát câu 2"]',
    );
    expect(button).not.toBeNull();
    expect(button?.className).toContain('size-11');
    // No square frame around the circle (`.btn-press` draws one per skin);
    // focus and press stay visible without it.
    expect(button?.className).not.toContain('btn-press');
    expect(button?.className).toContain('focus-visible:outline-3');
    expect(button?.querySelector('span')?.className).toContain(
      'group-active:bg-muted',
    );
    await act(async () => {
      button?.click();
    });
    expect(onPlay).toHaveBeenCalledWith(1);
  });

  it('keeps the active row readable in dark mode with a subtle tint', async () => {
    expect(transcriptRowClass(true)).toContain('bg-secondary/70');
    expect(transcriptRowClass(true)).toContain('dark:bg-secondary/20');
    const container = await renderList(false, vi.fn());
    const activeRow = container.querySelector('li > div');
    expect(activeRow?.className).toContain('dark:bg-secondary/20');
    const activeTime = activeRow?.querySelector('span.font-mono');
    expect(activeTime?.className).toContain('dark:text-foreground');
  });

  it('concealed rows render no sentence text but keep the Phát button', async () => {
    const onPlay = vi.fn();
    const container = await renderList(true, onPlay);
    expect(container.textContent).not.toContain('first hidden sentence');
    const button = container.querySelector<HTMLButtonElement>(
      '[aria-label="Phát câu 1"]',
    );
    expect(button).not.toBeNull();
    await act(async () => {
      button?.click();
    });
    expect(onPlay).toHaveBeenCalledWith(0);
  });

  // The current row carries two chips; neither may push it to a second line.
  it('never wraps the chips of a concealed row', async () => {
    const container = await renderList(true, vi.fn());
    const meta = container.querySelector('li > div > span:not([aria-hidden])');
    expect(meta?.className).toContain('whitespace-nowrap');
    expect(meta?.className).not.toContain('flex-wrap');
  });

  // Băng từ spaces capitals out: the queue line keeps them tight and, when
  // it is still too long, the time gives way, never the chips or Phát.
  it('cannot run into Phát', async () => {
    const container = await renderList(true, vi.fn());
    const meta = container.querySelector('li > div > span:not([aria-hidden])')!;
    const [time, chip] = [...meta.children];

    expect(meta.className).toContain('tracking-normal!');
    expect(meta.className).toContain('overflow-hidden');
    expect(time?.className).toContain('truncate');
    expect(time?.className).toContain('min-w-0');
    expect(chip?.className).toContain('shrink-0');
  });

  // A queue row holds no text, so number, time, chips and Phát share a line.
  it('keeps a concealed row on one line', async () => {
    const container = await renderList(true, vi.fn());
    for (const row of container.querySelectorAll('li > div')) {
      const play = row.querySelector('button');
      expect(play?.parentElement).toBe(row);
      expect(row.className).toContain('items-center');
      expect(row.textContent).toMatch(/\d:\d\d–\d:\d\d/);
    }
    expect(container.querySelectorAll('li > div')).toHaveLength(2);
    // The placeholder height of a skipped row matches the shorter row.
    expect(container.querySelectorAll('li')[1]?.className).toContain(
      'contain-intrinsic-size:auto_3.75rem',
    );
  });
});

describe('SentenceList translations', () => {
  async function renderWith(
    props: Partial<React.ComponentProps<typeof SentenceList>>,
  ) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(
        createElement(SentenceList, {
          currentIndex: 0,
          onPlay: vi.fn(),
          segments,
          ...props,
        }),
      );
    });
    return container;
  }

  it('shows VI translations under Luyện rows with the transcript typography', async () => {
    const translations = new Map([['s1', 'Câu thứ nhất.'], ['s2', 'Câu thứ hai.']]);
    const container = await renderWith({
      concealed: false,
      translations,
      transcriptStyle: {
        en: {
          fontFamily: 'inter',
          fontWeight: 700,
          italic: false,
          sizePercent: 100,
        },
        vi: {
          fontFamily: 'serif',
          fontWeight: 500,
          italic: true,
          sizePercent: 100,
        },
      },
    });
    const lines = [
      ...container.querySelectorAll<HTMLElement>('[lang="vi"]'),
    ];
    expect(lines.map((node) => node.textContent)).toEqual([
      'Câu thứ nhất.',
      'Câu thứ hai.',
    ]);
    expect(lines[0]?.className).toContain('text-foreground/75');
    expect(lines[0]?.className).toContain('dark:text-foreground/85');
    expect(lines[0]?.className).toContain('italic');
    expect(lines[0]?.className).toContain('select-none');
    expect(lines[0]?.style.fontFamily).toContain('Georgia');
    expect(lines[0]?.style.fontSize).toBe('13px');
    // The translation is not a lookup target.
    expect(lines[0]?.hasAttribute('data-lookup-text')).toBe(false);
    expect(
      container.querySelector('[aria-label*="Câu thứ nhất."]')?.getAttribute(
        'aria-label',
      ),
    ).toContain('Câu thứ nhất.');
  });

  it('shows Đang dịch… for a pending row', async () => {
    const container = await renderWith({
      concealed: false,
      pending: new Set(['s1']),
    });
    const line = container.querySelector<HTMLElement>('[lang="vi"]');
    expect(line?.textContent).toBe('Đang dịch…');
    expect(line?.className).toContain('text-[11px]');
    expect(line?.className).toContain('italic');
  });

  it('never renders a translation or pending row in the concealed queue', async () => {
    const container = await renderWith({
      concealed: true,
      translations: new Map([['s1', 'Không được lộ.'], ['s2', 'Không được lộ 2.']]),
      pending: new Set(['s1']),
    });
    expect(container.querySelector('[lang="vi"]')).toBeNull();
    expect(container.textContent).not.toContain('Không được lộ');
    expect(container.textContent).not.toContain('Đang dịch…');
  });
});

describe('SentenceList transcript typography', () => {
  it('applies the saved EN font style to the visible sentence', async () => {
    const container = await renderList(false, vi.fn(), {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: true,
        sizePercent: 125,
      },
      vi: {
        fontFamily: 'inter',
        fontWeight: 500,
        italic: true,
        sizePercent: 100,
      },
    });
    const texts = [
      ...container.querySelectorAll<HTMLElement>('[data-lookup-text]'),
    ];
    expect(texts).toHaveLength(2);
    expect(texts[0]?.textContent).toBe('first hidden sentence');
    expect(texts[0]?.style.fontFamily).toContain('Georgia');
    expect(texts[0]?.style.fontWeight).toBe('800');
    expect(texts[0]?.style.fontStyle).toBe('italic');
    expect(texts[0]?.style.fontSize).toBe('17.5px');
    // Active and inactive rows share the same ink and font style.
    expect(texts[0]?.className).toBe(texts[1]?.className);
    expect(texts[0]?.className).toContain('text-foreground');
    expect(texts[0]?.style.cssText).toBe(texts[1]?.style.cssText);
  });
});
