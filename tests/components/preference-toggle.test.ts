// @vitest-environment happy-dom
/** One preference: its name, a short hint and a switch (ticket I1). */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { PreferenceToggle } from '@/components/PreferenceToggle';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('PreferenceToggle', () => {
  it('is a switch named by the title and described by the hint', async () => {
    const onChange = vi.fn();
    const root = createRoot(
      document.body.appendChild(document.createElement('div')),
    );
    await act(async () =>
      root.render(
        createElement(PreferenceToggle, {
          checked: true,
          hint: 'Danh sách tự cuộn.',
          label: 'Tự cuộn transcript',
          onChange,
        }),
      ),
    );
    const control = document.querySelector<HTMLElement>('[role="switch"]')!;
    const text = (id: string | null) =>
      document.getElementById(id ?? '')?.textContent;

    expect(control.getAttribute('aria-checked')).toBe('true');
    expect(text(control.getAttribute('aria-labelledby'))).toBe(
      'Tự cuộn transcript',
    );
    expect(text(control.getAttribute('aria-describedby'))).toBe(
      'Danh sách tự cuộn.',
    );
    expect(document.body.textContent).not.toMatch(/Bật|Tắt/);

    await act(async () => control.click());
    expect(onChange).toHaveBeenCalledWith(false);

    await act(async () => root.unmount());
    document.body.innerHTML = '';
  });
});
