/**
 * Sub-screen header rows keep 12px between the back button and the title, so
 * a skin's hard shadow never touches the text.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const source = (file: string) =>
  readFileSync(new URL(`../src/screens/${file}`, import.meta.url), 'utf8');

/** The classes of the element whose opening tag holds the back button. */
function rowClasses(file: string, tag: string): string {
  const text = source(file);
  const back = text.search(/aria-label="Quay lại[^"]*"/);
  const open = text.lastIndexOf(`<${tag}`, back);
  return /className="([^"]*)"/.exec(text.slice(open, back))?.[1] ?? '';
}

describe('sub-screen header rows', () => {
  it.each([
    ['Article.tsx', 'header'],
    ['Library.tsx', 'header'],
    ['Player.tsx', 'header'],
  ])('%s leaves a 12px gap beside the back button', (file, tag) => {
    expect(rowClasses(file, tag).split(' ')).toContain('gap-3');
  });

  // Tra từ's Quay lại sits in the shared sheet's title row.
  it('BottomSheet leaves a 12px gap beside the back button', () => {
    const text = readFileSync(
      new URL('../src/app/BottomSheet.tsx', import.meta.url),
      'utf8',
    );
    const row = /<div className="([^"]*)">\s*\{leading\}/.exec(text)?.[1] ?? '';
    expect(row.split(' ')).toContain('gap-3');
  });
});
