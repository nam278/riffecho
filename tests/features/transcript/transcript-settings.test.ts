// @vitest-environment happy-dom
/**
 * Extension Settings → Hiển thị → Transcript (owner request 2027-01-02):
 * preview and both font cards render, and controls patch the shared style.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TranscriptSettings } from '@/features/transcript/components/TranscriptSettings';
import {
  createDefaultTranscriptStyle,
  type TranscriptStyle,
} from '@/lib/transcript-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

async function render(style: TranscriptStyle, onStyleChange = vi.fn()) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(TranscriptSettings, { style, onStyleChange }),
    );
  });
  return { container, onStyleChange };
}

describe('TranscriptSettings (extension)', () => {
  it('renders the preview and both line cards', async () => {
    const { container } = await render(createDefaultTranscriptStyle());
    expect(
      container.querySelector('[aria-label="Xem trước kiểu chữ transcript"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Kiểu chữ transcript Tiếng Anh"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Kiểu chữ transcript Tiếng Việt"]'),
    ).not.toBeNull();
    expect(
      container.querySelector<HTMLElement>(
        '[data-transcript-preview="en"]',
      )?.style.fontWeight,
    ).toBe('700');
    expect(
      container.querySelector<HTMLElement>(
        '[data-transcript-preview="vi"]',
      )?.style.fontStyle,
    ).toBe('italic');
    expect(container.textContent).toContain('Khôi phục tất cả');
  });

  it('patches the EN italic toggle and leaves VI untouched', async () => {
    const style = createDefaultTranscriptStyle();
    const { container, onStyleChange } = await render(style);
    const toggle = container.querySelector<HTMLButtonElement>(
      '[aria-label="Chữ nghiêng transcript Tiếng Anh"]',
    );
    expect(toggle).not.toBeNull();
    await act(async () => {
      toggle?.click();
    });
    expect(onStyleChange).toHaveBeenCalledTimes(1);
    const next = onStyleChange.mock.calls[0]?.[0] as TranscriptStyle;
    expect(next.en.italic).toBe(true);
    expect(next.vi).toBe(style.vi);
  });

  it('resets only the chosen line from its card button', async () => {
    const style: TranscriptStyle = {
      en: { fontFamily: 'serif', fontWeight: 800, italic: true, sizePercent: 120 },
      vi: { fontFamily: 'mono', fontWeight: 400, italic: false, sizePercent: 90 },
    };
    const { container, onStyleChange } = await render(style);
    const reset = container.querySelector<HTMLButtonElement>(
      '[aria-label="Khôi phục mặc định transcript Tiếng Anh"]',
    );
    await act(async () => {
      reset?.click();
    });
    const next = onStyleChange.mock.calls[0]?.[0] as TranscriptStyle;
    expect(next.en).toEqual(createDefaultTranscriptStyle().en);
    expect(next.vi).toBe(style.vi);
  });
});
