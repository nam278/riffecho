// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { ModeToggle } from '@/components/ModeToggle';
import { PRACTICE_MODES } from '@/lib/modes';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

async function labels(modes?: typeof PRACTICE_MODES, onChange = vi.fn()) {
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  await act(async () =>
    root.render(
      createElement(ModeToggle, { mode: 'watch', modes, onChange }),
    ),
  );
  const buttons = [...host.querySelectorAll('button')];
  return { root, buttons, names: buttons.map((button) => button.textContent) };
}

describe('the mode tabs', () => {
  it('shows the three tabs both apps have unless told more', async () => {
    const { root, names } = await labels();

    expect(names).toEqual(['Xem', 'Luyện', 'Nghe chép']);
    await act(async () => root.unmount());
  });

  it('adds Mẫu câu where the app has it', async () => {
    const onChange = vi.fn();
    const { root, buttons, names } = await labels(PRACTICE_MODES, onChange);

    expect(names).toEqual(['Xem', 'Luyện', 'Nghe chép', 'Mẫu câu']);
    await act(async () => buttons[3]!.click());
    expect(onChange).toHaveBeenCalledWith('phrases');
    await act(async () => root.unmount());
  });
});
