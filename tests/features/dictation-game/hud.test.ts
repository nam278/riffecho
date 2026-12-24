// @vitest-environment happy-dom
/**
 * The one panel above the practice card (ticket I1, as mobile spec §6.4/§6.5):
 * the progress row over the battle panel, folding to one row while the learner
 * types or a take records.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DictationGameHud } from '@/features/dictation-game/components/DictationGameHud';
import {
  createDefaultDictationGamePlay,
  createDefaultDictationGameProfile,
} from '@/lib/dictation-game';

const noop = () => {};
const progress = {
  value: 2,
  total: 6,
  label: 'Đã chép',
  ariaLabel: 'Đã chép 2 trên 6 câu',
  icon: 'headphones' as const,
};

function render(compact: boolean) {
  const node = document.createElement('div');
  node.innerHTML = renderToStaticMarkup(
    createElement(DictationGameHud, {
      armedSkill: null,
      compact,
      onArm: noop,
      onOpenJourney: noop,
      onOpenLibrary: noop,
      play: createDefaultDictationGamePlay(),
      profile: createDefaultDictationGameProfile(0),
      progress,
      reward: null,
    }),
  );
  return node;
}

const names = (node: HTMLElement) =>
  [...node.querySelectorAll('button')].map(
    (button) =>
      button.getAttribute('aria-label') ?? button.textContent?.trim() ?? '',
  );

describe('the practice panel', () => {
  it('puts the progress, the library and the journey on one row', () => {
    const node = render(false);

    expect(
      node.querySelector('[aria-label="Đã chép 2 trên 6 câu"]'),
    ).not.toBeNull();
    expect(node.textContent).toContain('Đã chép 2/6');
    expect(names(node).slice(0, 2)).toEqual(['Tàng Kinh Các', 'Hành trình']);
    expect(node.querySelector('[aria-label="Chiêu"]')).not.toBeNull();
  });

  it('keeps the chapter as the description of Hành trình, not a row', () => {
    const node = render(false);
    const journey = node.querySelector('[aria-label="Hành trình"]')!;
    const chapter = node.querySelector(
      `#${CSS.escape(journey.getAttribute('aria-describedby')!)}`,
    )!;

    expect(chapter.textContent).toContain('Chặng 1');
    expect(chapter.className).toContain('sr-only');
  });

  it('folds to one row, keeping both buttons for the keyboard', () => {
    const node = render(true);

    expect(node.querySelector('[role="progressbar"]')).toBeNull();
    expect(node.querySelector('[aria-label="Chiêu"]')).toBeNull();
    expect(names(node)).toEqual(['Tàng Kinh Các', 'Hành trình']);
  });
});
