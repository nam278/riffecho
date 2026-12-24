// @vitest-environment happy-dom
/**
 * Reader-home reading-history section (#224, mobile spec §6.10): while
 * the omnibox is empty (same gating as the preset grid) the latest
 * opened articles show newest-first with title + source/time; tapping
 * a row reopens it through `onOpenArticle`, the trash button deletes
 * one entry, and Xoá tất cả asks inline first (two-step confirm like
 * ResetJourney). Empty history hides the section entirely.
 */
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReaderHomeScreen } from '@/screens/ReaderHome';
import {
  loadReadingHistory,
  recordReadingHistory,
  type ReadingHistoryStore,
} from '@/state/reader-history';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const roots: Root[] = [];

function fakeStore(): ReadingHistoryStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (keys) => {
      if (keys === undefined || keys === null) return Object.fromEntries(data);
      const wanted = Array.isArray(keys) ? keys : [keys];
      const out: Record<string, unknown> = {};
      for (const key of wanted) if (data.has(key)) out[key] = data.get(key);
      return out;
    },
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) data.set(key, value);
    },
    remove: async (keys) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) data.delete(key);
    },
  };
}

async function renderReaderHome(
  onOpenArticle: (url: string) => void,
  historyArea: ReadingHistoryStore,
) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ReaderHomeScreen, { onOpenArticle, historyArea }),
    );
  });
  // Let the mount-time history load settle.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return container;
}

function buttonByLabel(container: HTMLElement, label: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>('button')].find(
      (button) => button.getAttribute('aria-label') === label,
    ) ?? null
  );
}

function buttonByText(container: HTMLElement, text: string): HTMLElement | null {
  return (
    [...container.querySelectorAll<HTMLElement>('button')].find(
      (button) => button.textContent?.trim() === text,
    ) ?? null
  );
}

async function click(element: HTMLElement | null): Promise<void> {
  expect(element).not.toBeNull();
  await act(async () => {
    element?.click();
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

describe('ReaderHome reading history (#224)', () => {
  it('shows seeded entries newest-first with source and time', async () => {
    const store = fakeStore();
    const now = Date.now();
    await recordReadingHistory(store, {
      url: 'https://example.com/older-story',
      title: 'Older story',
      now: now - 2 * 86_400_000,
    });
    await recordReadingHistory(store, {
      url: 'https://www.voanews.com/newest-story',
      title: 'Newest story',
      now,
    });

    const container = await renderReaderHome(() => undefined, store);

    expect(container.textContent).toContain('Lịch sử');
    expect(container.textContent).toContain('Newest story');
    expect(container.textContent).toContain('www.voanews.com');
    expect(container.textContent).toContain('Vừa xong');
    expect(container.textContent).toContain('Older story');
    expect(container.textContent).toContain('2 ngày trước');
    const text = container.textContent ?? '';
    expect(text.indexOf('Newest story')).toBeLessThan(text.indexOf('Older story'));
  });

  it('keeps a very long title inside the row (no horizontal overflow)', async () => {
    // Regression (device QA 2026-12-14): a long headline blew the
    // grid row past the screen edge, pushing the delete button out.
    // The row is a grid item, so it needs min-w-0 to shrink below
    // content size; title/metadata spans carry truncate.
    const store = fakeStore();
    const longTitle =
      'Singapore couple win court order to force $1.1M flat sale after decade-long family dispute over inherited property rights';
    await recordReadingHistory(store, {
      url: 'https://example.com/long-story',
      title: longTitle,
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);

    const titleSpan = [...container.querySelectorAll('span')].find(
      (span) => span.textContent === longTitle,
    );
    expect(titleSpan?.className).toContain('truncate');
    const metaSpan = [...container.querySelectorAll('span')].find((span) =>
      span.textContent?.startsWith('example.com'),
    );
    expect(metaSpan?.className).toContain('truncate');
    expect(titleSpan?.closest('div')?.className).toContain('min-w-0');
    expect(buttonByLabel(container, `Xoá ${longTitle}`)).toBeTruthy();
  });

  it('draws one border per row with a quiet delete icon', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);

    const open = buttonByLabel(container, 'Mở Climate story');
    expect(open?.className).not.toContain('btn-press');
    expect(open?.className).toContain('focus-visible:outline-3');
    expect(open?.className).toContain('active:bg-muted');
    expect(open?.parentElement?.className).toContain('border-2');

    const trash = buttonByLabel(container, 'Xoá Climate story');
    expect(trash?.className).toContain('text-muted-foreground');
    expect(trash?.className).not.toContain('bg-destructive');
  });

  it('opens the tapped entry through onOpenArticle', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const onOpenArticle = vi.fn<(url: string) => void>();
    const container = await renderReaderHome(onOpenArticle, store);

    await click(buttonByLabel(container, 'Mở Climate story'));

    expect(onOpenArticle).toHaveBeenCalledTimes(1);
    expect(onOpenArticle).toHaveBeenCalledWith('https://example.com/story');
  });

  it('deletes one entry from the row trash button (>=44pt)', async () => {
    const store = fakeStore();
    const now = Date.now();
    await recordReadingHistory(store, {
      url: 'https://example.com/first',
      title: 'First story',
      now: now - 1000,
    });
    await recordReadingHistory(store, {
      url: 'https://example.com/second',
      title: 'Second story',
      now,
    });
    const container = await renderReaderHome(() => undefined, store);

    const deleteButton = buttonByLabel(container, 'Xoá Second story');
    expect(deleteButton?.className).toContain('min-h-11');
    expect(deleteButton?.className).toContain('min-w-11');
    await click(deleteButton);

    expect(container.textContent).not.toContain('Second story');
    expect(container.textContent).toContain('First story');
    expect((await loadReadingHistory(store)).map((item) => item.url)).toEqual([
      'https://example.com/first',
    ]);
  });

  it('clear-all asks inline before wiping (two-step confirm)', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);

    await click(buttonByText(container, 'Xoá tất cả'));

    expect(container.textContent).toContain('Xoá toàn bộ lịch sử');
    // First tap only asks — nothing deleted yet.
    expect((await loadReadingHistory(store)).length).toBe(1);

    await click(buttonByText(container, 'Xoá tất cả'));

    expect(await loadReadingHistory(store)).toEqual([]);
    expect(container.textContent).not.toContain('Lịch sử');
    expect(container.textContent).not.toContain('Climate story');
  });

  it('cancelling clear-all keeps every entry', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);

    await click(buttonByText(container, 'Xoá tất cả'));
    await click(buttonByText(container, 'Huỷ'));

    expect(container.textContent).toContain('Climate story');
    expect((await loadReadingHistory(store)).length).toBe(1);
  });

  it('hides the section when history is empty', async () => {
    const container = await renderReaderHome(() => undefined, fakeStore());
    expect(container.textContent).not.toContain('Lịch sử');
    expect(container.textContent).toContain('Nguồn đọc sẵn');
  });

  it('resets an armed clear-all confirm when the omnibox gets text', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);

    await click(buttonByText(container, 'Xoá tất cả'));
    expect(container.textContent).toContain('Xoá toàn bộ lịch sử');

    // Typing hides the section; the armed confirm must not survive it.
    await typeInAddressInput(container, 'voanews.com');
    await typeInAddressInput(container, '');

    expect(container.textContent).toContain('Climate story');
    expect(container.textContent).not.toContain('Xoá toàn bộ lịch sử');
    expect((await loadReadingHistory(store)).length).toBe(1);
  });

  it('hides history while the omnibox has text, like the presets', async () => {
    const store = fakeStore();
    await recordReadingHistory(store, {
      url: 'https://example.com/story',
      title: 'Climate story',
      now: Date.now(),
    });
    const container = await renderReaderHome(() => undefined, store);
    expect(container.textContent).toContain('Climate story');

    await typeInAddressInput(container, 'voanews.com');

    expect(container.textContent).not.toContain('Climate story');
    expect(container.textContent).not.toContain('Lịch sử');

    await typeInAddressInput(container, '');

    expect(container.textContent).toContain('Climate story');
  });
});
