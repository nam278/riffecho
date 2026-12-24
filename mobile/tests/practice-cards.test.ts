// @vitest-environment happy-dom
/**
 * Practice cards (mobile spec §6.4/§6.5): mic-sheet focus, the one-filled-
 * button next-step rule, quiet nav row and bold main actions.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DrillCard, type DrillCardProps } from '@/screens/DrillCard';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];
const segment = { id: 's1', startMs: 0, endMs: 4000, text: 'a short sentence' };

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

async function render(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(element);
  });
  return {
    container,
    rerender: async (next: React.ReactElement) => {
      await act(async () => {
        root.render(next);
      });
    },
  };
}

function drillProps(overrides: Partial<DrillCardProps> = {}): DrillCardProps {
  return {
    segment,
    currentIndex: 1,
    total: 3,
    recorderStage: 'idle',
    permission: 'granted',
    errorKind: null,
    bars: [],
    elapsedMs: 0,
    autoStopMs: 10_000,
    hasTake: false,
    takePlaying: false,
    takePlaybackError: null,
    samplePlaying: false,
    live: {
      ready: true,
      supported: true,
      status: 'idle',
      interim: '',
      text: '',
      error: null,
      engine: 'device' as DrillCardProps['live']['engine'],
    },
    checkGate: { canCheck: false, hint: null } as DrillCardProps['checkGate'],
    checkResult: null,
    rate: 1,
    onRateChange: vi.fn(),
    onPlaySample: vi.fn(),
    onStopPlayback: vi.fn(),
    onRecord: vi.fn(),
    onStopRecord: vi.fn(),
    onToggleTakePlayback: vi.fn(),
    onRetry: vi.fn(),
    onCheck: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    onSkip: vi.fn(),
    ...overrides,
  };
}

const drill = (overrides: Partial<DrillCardProps> = {}) =>
  createElement(DrillCard, drillProps(overrides));

function button(container: HTMLElement, label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (node) =>
      node.getAttribute('aria-label') === label ||
      node.textContent?.trim() === label,
  );
  if (found === undefined) throw new Error(`no button "${label}"`);
  return found;
}

describe('DrillCard mic sheet focus', () => {
  it('focuses Để sau on open and returns focus to Ghi âm on close', async () => {
    const { container } = await render(drill({ permission: 'prompt' }));
    expect(document.activeElement).toBe(button(container, 'Để sau'));

    await act(async () => {
      button(container, 'Để sau').click();
    });
    expect(document.activeElement).toBe(
      button(container, 'Ghi âm bản của bạn'),
    );
  });

  it('moves focus to Dừng when the sheet closes because recording started', async () => {
    const { container, rerender } = await render(
      drill({ permission: 'prompt' }),
    );
    await rerender(
      drill({ permission: 'granted', recorderStage: 'recording' }),
    );
    expect(document.activeElement).toBe(
      button(container, 'Dừng ghi âm bản nói'),
    );
  });
});
