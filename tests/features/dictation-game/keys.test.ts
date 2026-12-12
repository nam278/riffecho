import { describe, expect, it } from 'vitest';

import {
  dictationGameTargetOwnsArrowKeys,
  type DictationGameKeyTarget,
} from '@/features/dictation-game/keys';

function target(
  tagName: string,
  options: {
    role?: string;
    editable?: boolean;
    inGroup?: boolean;
  } = {},
): DictationGameKeyTarget {
  return {
    tagName,
    isContentEditable: options.editable ?? false,
    getAttribute: (name) => (name === 'role' ? (options.role ?? null) : null),
    closest: () => (options.inGroup === true ? {} : null),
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

  it('lets roving-focus widgets keep the arrows', () => {
    for (const role of ['tab', 'slider', 'radio']) {
      expect(dictationGameTargetOwnsArrowKeys(target('BUTTON', { role }))).toBe(
        true,
      );
    }
    expect(
      dictationGameTargetOwnsArrowKeys(target('BUTTON', { inGroup: true })),
    ).toBe(true);
  });

  it('keeps paging for plain buttons, the dialog body and no target', () => {
    expect(dictationGameTargetOwnsArrowKeys(target('BUTTON'))).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(target('DIV'))).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(null)).toBe(false);
    expect(dictationGameTargetOwnsArrowKeys(new EventTarget())).toBe(false);
  });
});
