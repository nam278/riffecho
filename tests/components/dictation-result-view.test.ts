// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DictationResultView } from '@/components/DictationResultView';
import { checkDictation } from '@/lib/dictation';

const NOTE = 'Chữ mờ không tính điểm.';

function render(original: string, typed: string, showCounts = true): string {
  const result = checkDictation(original, typed)!;
  const markup = renderToStaticMarkup(
    createElement(DictationResultView, { result, showCounts }),
  );
  return markup;
}

const text = (markup: string) => markup.replace(/<[^>]*>/g, '');

describe('DictationResultView', () => {
  it('counts a near word as right and still names it', () => {
    const shown = text(render('two green planets', 'two green planet'));
    expect(shown).toContain('Đúng 3/3 từ');
    expect(shown).toContain('1 gần đúng');
  });

  it('names near words without counting them below half exact', () => {
    const shown = text(render('huge red rockets', 'hug red rocket'));
    expect(shown).toContain('Đúng 1/3 từ');
    expect(shown).toContain('2 gần đúng');
  });

  it('drops the count line when nothing is graded', () => {
    const shown = text(render('Um, uh.', 'um'));
    expect(shown).toContain('Um, uh.');
    expect(shown).not.toContain('Đúng');
    expect(shown).toContain(NOTE);
  });

  it('explains muted words only when there are any', () => {
    const muted = render('Um, we left.', 'we left');
    expect(text(muted)).toContain('Um, we left.');
    expect(text(muted)).toContain('Đúng 2/2 từ');
    expect(text(muted)).toContain(NOTE);
    // Not colour alone.
    expect(muted).toMatch(/class="[^"]*italic[^"]*">Um,/);

    expect(text(render('we left', 'we left'))).not.toContain(NOTE);
    expect(text(render('Um, we left.', 'we left', false))).toContain(NOTE);
  });
});
