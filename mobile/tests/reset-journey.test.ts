// @vitest-environment happy-dom
/**
 * Xoá hành trình confirm flow (#185 review): the "Đã xoá hành trình"
 * confirmation shows only when the fresh profile actually persisted;
 * a failed write keeps the confirm panel with an honest error line.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DICTATION_GAME_RESET_ERROR,
  DICTATION_GAME_RESET_TOAST,
  ResetJourney,
} from '@/screens/ResetJourney';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

async function renderReset(
  onReset: () => Promise<boolean>,
): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(createElement(ResetJourney, { onReset }));
  });
  return container;
}

async function clickButton(container: HTMLElement, text: string) {
  const button = [...container.querySelectorAll('button')].find(
    (node) => node.textContent?.trim() === text,
  );
  expect(button, `button "${text}"`).toBeDefined();
  await act(async () => {
    button?.click();
  });
  for (let i = 0; i < 10; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  }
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

describe('ResetJourney persist outcome', () => {
  it('shows the wiped confirmation only after a persisted reset', async () => {
    const onReset = vi.fn(async () => true);
    const container = await renderReset(onReset);
    await clickButton(container, 'Xoá hành trình');
    await clickButton(container, 'Xoá hành trình');
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(DICTATION_GAME_RESET_TOAST);
    expect(container.textContent).not.toContain(DICTATION_GAME_RESET_ERROR);
  });

  it('keeps the confirm panel with an error line when the write fails', async () => {
    const onReset = vi.fn(async () => false);
    const container = await renderReset(onReset);
    await clickButton(container, 'Xoá hành trình');
    await clickButton(container, 'Xoá hành trình');
    expect(container.textContent).toContain(DICTATION_GAME_RESET_ERROR);
    expect(container.textContent).not.toContain(DICTATION_GAME_RESET_TOAST);
    // Confirm panel stays so the learner can retry.
    expect(container.textContent).toContain('Giữ lại');
  });
});
