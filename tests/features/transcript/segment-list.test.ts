// @vitest-environment happy-dom
/**
 * Transcript row colours on extension: every translation line (active or
 * not) shares one muted ink, and dark-mode active rows use a subtle tint so
 * that same ink stays readable (owner feedback 2027-01-01).
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import { SegmentList } from '@/features/transcript/components/SegmentList';
import type { Segment } from '@/lib/messages';
import type { Progress } from '@/lib/storage';
import type { TranscriptStyle } from '@/lib/transcript-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const segments: Segment[] = [
  { id: 'a', startMs: 0, endMs: 2_000, text: 'First sentence' },
  { id: 'b', startMs: 2_000, endMs: 4_000, text: 'Second sentence' },
];

const progress: Progress = {
  activeSegmentId: 'b',
  loopMarks: [],
  riffState: {},
  lastOpenedAt: 0,
};

const roots: Root[] = [];

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('SegmentList translation colour', () => {
  it('uses the same muted translation colour on active and inactive rows', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    await act(async () => {
      root.render(
        createElement(SegmentList, {
          segments,
          activeId: 'b',
          progress,
          onSelect: () => undefined,
          translations: new Map([
            ['a', 'Câu một'],
            ['b', 'Câu hai'],
          ]),
        }),
      );
    });

    const translations = [
      ...container.querySelectorAll<HTMLElement>('span[lang="vi"]'),
    ];
    expect(translations).toHaveLength(2);
    expect(translations[0]?.textContent).toBe('Câu một');
    expect(translations[1]?.textContent).toBe('Câu hai');
    expect(translations[1]?.className).toBe(translations[0]?.className);
    expect(translations[1]?.className).toContain('text-foreground/75');
    expect(translations[1]?.className).toContain('dark:text-foreground/85');
    expect(translations[1]?.className).not.toContain(
      'text-secondary-foreground',
    );
    expect(translations[1]?.className).not.toContain(
      'text-muted-foreground',
    );

    const activeRow = container.querySelectorAll('li')[1]
      ?.firstElementChild as HTMLElement;
    expect(activeRow.className).toContain('dark:bg-secondary/20');
    const activeEnglish = activeRow.querySelector<HTMLElement>(
      '[data-lookup-text]',
    );
    const rows = [...container.querySelectorAll('li')];
    const activeEnglishAll = rows[1]?.querySelector<HTMLElement>(
      '[data-lookup-text]',
    );
    const inactiveEnglish = rows[0]?.querySelector<HTMLElement>(
      '[data-lookup-text]',
    );
    expect(activeEnglishAll?.className).toContain('text-foreground');
    expect(activeEnglishAll?.className).not.toContain(
      'text-secondary-foreground',
    );
    expect(activeEnglishAll?.className).toBe(inactiveEnglish?.className);
    expect(activeEnglish?.className).toContain('text-foreground');
  });
});

describe('SegmentList transcript typography', () => {
  it('applies the saved EN/VI font style to sentence and translation lines', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const transcriptStyle: TranscriptStyle = {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: true,
        sizePercent: 125,
      },
      vi: {
        fontFamily: 'mono',
        fontWeight: 400,
        italic: false,
        sizePercent: 90,
      },
    };
    await act(async () => {
      root.render(
        createElement(SegmentList, {
          segments,
          activeId: 'b',
          progress,
          onSelect: () => undefined,
          translations: new Map([
            ['a', 'Câu một'],
            ['b', 'Câu hai'],
          ]),
          transcriptStyle,
        }),
      );
    });

    const rows = container.querySelectorAll('li');
    const activeRow = rows[1]?.firstElementChild as HTMLElement;
    const inactiveRow = rows[0]?.firstElementChild as HTMLElement;
    const english = activeRow.querySelector<HTMLElement>(
      '[data-lookup-text]',
    );
    const vietnamese = activeRow.querySelector<HTMLElement>('span[lang="vi"]');
    expect(english?.style.fontFamily).toContain('Georgia');
    expect(english?.style.fontWeight).toBe('800');
    expect(english?.style.fontStyle).toBe('italic');
    expect(english?.style.fontSize).toBe('17.5px');
    expect(vietnamese?.style.fontFamily).toContain('monospace');
    expect(vietnamese?.style.fontWeight).toBe('400');
    expect(vietnamese?.style.fontStyle).toBe('normal');
    expect(vietnamese?.style.fontSize).toBe('11.7px');
    // One comparable-brightness translation colour applies on both rows.
    expect(vietnamese?.className).toContain('text-foreground/75');
    expect(vietnamese?.className).toContain('dark:text-foreground/85');
    const inactiveEnglish = inactiveRow.querySelector<HTMLElement>(
      '[data-lookup-text]',
    );
    const inactiveVietnamese =
      inactiveRow.querySelector<HTMLElement>('span[lang="vi"]');
    expect(english?.className).toBe(inactiveEnglish?.className);
    expect(english?.style.cssText).toBe(inactiveEnglish?.style.cssText);
    expect(vietnamese?.className).toBe(inactiveVietnamese?.className);
    expect(vietnamese?.style.cssText).toBe(
      inactiveVietnamese?.style.cssText,
    );
  });
});
