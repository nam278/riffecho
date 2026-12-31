// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { KittenTtsSettingsCard } from '@/components/KittenTtsSettingsCard';
import { kittenTtsSettingsView } from '@/lib/kitten-tts/view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
});

async function render(
  status: 'missing' | 'ready',
  onDownload = vi.fn(),
  onRemove = vi.fn(),
  voice = 'Eleanor',
  onVoiceChange = vi.fn(),
): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(KittenTtsSettingsCard, {
        view: kittenTtsSettingsView({
          status,
          progress: status === 'ready' ? 1 : 0,
          error: null,
        }),
        voice,
        onVoiceChange,
        onDownload,
        onRemove,
      }),
    );
  });
  return container;
}

describe('KittenTtsSettingsCard', () => {
  it('shows the download button only while the model is missing', async () => {
    const onDownload = vi.fn();
    const el = await render('missing', onDownload);
    expect(el.textContent).toContain('Kitten TTS 2 Nano');
    expect(el.textContent).toContain('Chưa tải model');
    expect(el.querySelector('[aria-label="Giọng đọc Kitten"]')).not.toBeNull();
    const button = [...el.querySelectorAll('button')].find((node) =>
      node.textContent?.includes('Tải model Kitten'),
    );
    expect(button).toBeDefined();
    expect(el.textContent).not.toContain('Xoá model Kitten');
    await act(async () => button?.click());
    expect(onDownload).toHaveBeenCalledTimes(1);
  });

  it('shows removal and no download once the model is ready', async () => {
    const onRemove = vi.fn();
    const el = await render('ready', vi.fn(), onRemove);
    expect(el.textContent).toContain('Đã có model');
    expect(el.textContent).not.toContain('Tải model Kitten');
    const button = [...el.querySelectorAll('button')].find((node) =>
      node.textContent?.includes('Xoá model Kitten'),
    );
    expect(button).toBeDefined();
    await act(async () => button?.click());
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
