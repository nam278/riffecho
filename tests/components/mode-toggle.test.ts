// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { ModeToggle } from '@/components/ModeToggle';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('the mode tabs', () => {
  it('shows the four tabs both apps have, Mẫu câu last', async () => {
    const onChange = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    await act(async () =>
      root.render(createElement(ModeToggle, { mode: 'watch', onChange })),
    );
    const buttons = [...host.querySelectorAll('button')];

    expect(buttons.map((button) => button.textContent)).toEqual([
      'Xem',
      'Luyện',
      'Nghe chép',
      'Mẫu câu',
    ]);
    await act(async () => buttons[3]!.click());
    expect(onChange).toHaveBeenCalledWith('phrases');
    await act(async () => root.unmount());
  });
});
