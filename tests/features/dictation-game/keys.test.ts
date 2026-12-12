import { describe, expect, it } from 'vitest';

import {
  dictationGameTargetOwnsArrowKeys,
  type DictationGameKeyTarget,
} from '@/features/dictation-game/keys';

// The test env is node, so targets are plain objects shaped like the DOM
// properties a browser exposes on a focused element.
function target(
  tagName: string,
  options: { attributes?: Record<string, string>; editable?: boolean } = {},
): DictationGameKeyTarget {
  const attributes = options.attributes ?? {};
  return {
    tagName,
    isContentEditable: options.editable ?? false,
    getAttribute: (name) => attributes[name] ?? null,
  };
}

describe('dictationGameTargetOwnsArrowKeys', () => {
  it('lets text fields, selects and contenteditable keep the arrows', () => {
    expect(dictationGameTargetOwnsArrowKeys(target('INPUT'))).toBe(true);
    expect(dictationGameTargetOwnsArrowKeys(target('textarea'))).toBe(true);
    expect(dictationGameTargetOwnsArrowKeys(target('SELECT'))).toBe(true);
    expect(
      dictationGameTargetOwnsArrowKeys(target('DIV', { editable: true })),
    ).toBe(true);
  });

  it('lets tabs, sliders and spin buttons keep the arrows', () => {
    for (const role of ['tab', 'slider', 'spinbutton']) {
      expect(
        dictationGameTargetOwnsArrowKeys(
          target('DIV', { attributes: { role } }),
        ),
      ).toBe(true);
    }
  });

  it('keeps paging for plain buttons, the dialog body and no target', () => {
    expect(dictationGameTargetOwnsArrowKeys(target('BUTTON'))).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(target('DIV'))).toBe(false);
    expect(
      dictationGameTargetOwnsArrowKeys(
        target('BUTTON', { attributes: { role: 'button' } }),
      ),
    ).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(null)).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(new EventTarget())).toBe(false);
  });
});
