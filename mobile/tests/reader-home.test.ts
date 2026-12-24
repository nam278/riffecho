// @vitest-environment happy-dom
/**
 * Reader-home preset grid (#219) + smart omnibox (#220, mobile spec
 * §6.10): while the input is empty the screen shows the fixed source
 * presets; tapping one opens that publisher homepage through the
 * same `onOpenArticle` seam as a typed address (#218 article
 * WebView). Typing in the input hides the grid so the entry surface
 * stays focused; submitting a keyword opens a Google search and a
 * typed address opens as-is, both through `onOpenArticle`.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReaderHomeScreen } from '@/screens/ReaderHome';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

async function renderReaderHome(onOpenArticle: (url: string) => void) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(createElement(ReaderHomeScreen, { onOpenArticle }));
  });
  return container;
}

function presetButton(container: HTMLElement, label: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>('button')].find((button) =>
      button.textContent?.includes(label),
    ) ?? null
  );
}

async function submitOmnibox(container: HTMLElement) {
  const form = container.querySelector('form');
  expect(form).not.toBeNull();
  await act(async () => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

async function typeInAddressInput(container: HTMLElement, text: string) {
  const input = container.querySelector<HTMLInputElement>(
    '[aria-label="Địa chỉ web hoặc từ khoá tìm kiếm"]',
  );
  expect(input).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(input as HTMLInputElement),
    'value',
  )?.set;
  await act(async () => {
    setter?.call(input, text);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('ReaderHome preset grid (#219)', () => {
  it('shows the six fixed sources while the address input is empty', async () => {
    const container = await renderReaderHome(() => undefined);

    for (const label of [
      'VOA Learning English',
      'BBC Learning English',
      'Guardian',
      'Tuổi Trẻ News',
      'Vietnam News',
      'VnExpress International',
    ]) {
      const button = presetButton(container, label);
      expect(button, label).not.toBeNull();
      expect(button?.className).toContain('min-h-11');
    }
  });

  it('lays the presets out as compact two-column tiles without chevrons', async () => {
    const container = await renderReaderHome(() => undefined);

    const tile = presetButton(container, 'VnExpress International');
    expect(tile?.parentElement?.className).toContain('grid-cols-2');
    expect(tile?.querySelector('svg')).toBeNull();
    expect(tile?.querySelector('.line-clamp-2')?.textContent).toBe(
      'VnExpress International',
    );
  });

  it('titles the tab like the others and ends on one short hint', async () => {
    const container = await renderReaderHome(() => undefined);

    expect(container.querySelector('h1')?.className).toContain('comic-title');
    expect([...container.querySelectorAll('main > p')].at(-1)?.textContent).toBe(
      'Từ khoá bạn gõ được tìm trên Google. Chạm hoặc bôi đen từ trong bài để tra nghĩa.',
    );
  });

  it('opens the tapped preset homepage through onOpenArticle', async () => {
    const onOpenArticle = vi.fn<(url: string) => void>();
    const container = await renderReaderHome(onOpenArticle);

    await act(async () => {
      presetButton(container, 'BBC Learning English')?.click();
    });

    expect(onOpenArticle).toHaveBeenCalledTimes(1);
    expect(onOpenArticle).toHaveBeenCalledWith(
      'https://www.bbc.co.uk/learningenglish',
    );
  });

  it('hides the preset grid once the address input has text', async () => {
    const container = await renderReaderHome(() => undefined);

    await typeInAddressInput(container, 'voanews.com');

    for (const label of [
      'VOA Learning English',
      'BBC Learning English',
      'Guardian',
      'Tuổi Trẻ News',
      'Vietnam News',
      'VnExpress International',
    ]) {
      expect(presetButton(container, label), label).toBeNull();
    }
  });

  it('opens a typed keyword as a Google search (#220)', async () => {
    const onOpenArticle = vi.fn<(url: string) => void>();
    const container = await renderReaderHome(onOpenArticle);

    await typeInAddressInput(container, 'climate change');
    await submitOmnibox(container);

    expect(onOpenArticle).toHaveBeenCalledTimes(1);
    expect(onOpenArticle).toHaveBeenCalledWith(
      'https://www.google.com/search?q=climate%20change',
    );
  });

  it('opens a typed address as before (#220)', async () => {
    const onOpenArticle = vi.fn<(url: string) => void>();
    const container = await renderReaderHome(onOpenArticle);

    await typeInAddressInput(container, 'voanews.com/science');
    await submitOmnibox(container);

    expect(onOpenArticle).toHaveBeenCalledTimes(1);
    expect(onOpenArticle).toHaveBeenCalledWith(
      'https://voanews.com/science',
    );
  });

  it('refuses a non-http(s) scheme at the input instead of opening (#220)', async () => {
    const onOpenArticle = vi.fn<(url: string) => void>();
    const container = await renderReaderHome(onOpenArticle);

    await typeInAddressInput(container, 'ftp://example.com/file');
    await submitOmnibox(container);

    expect(onOpenArticle).not.toHaveBeenCalled();
    expect(container.textContent).toContain('http');
  });

  it('shows the preset grid again when the input is cleared', async () => {
    const container = await renderReaderHome(() => undefined);

    await typeInAddressInput(container, 'voanews.com');
    await typeInAddressInput(container, '');

    expect(presetButton(container, 'Guardian')).not.toBeNull();
  });
});
