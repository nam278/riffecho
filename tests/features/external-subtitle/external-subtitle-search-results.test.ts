// @vitest-environment happy-dom
/**
 * Per-provider search result tabs (#288 owner tweak): all four providers show
 * as accessible tabs, the first tab with results is selected, each tab only
 * lists its own results or its compact empty/missing-key/error state.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSearchResults } from '@/features/external-subtitle/components/ExternalSubtitleSearchResults';
import type {
  ExternalSubtitleProviderStatus,
  ExternalSubtitleSearchResult,
} from '@/lib/external-subtitle-providers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  host?.remove();
  host = null;
  document.body.replaceChildren();
});

const result = (
  provider: ExternalSubtitleSearchResult['provider'],
  id: string,
): ExternalSubtitleSearchResult => ({
  provider,
  id: `${provider}:${id}`,
  name: `${provider}-${id}.srt`,
  language: 'en',
  downloads: 10,
  url: 'https://mysubs.org/s/1.srt',
  fileName: `${provider}-${id}.srt`,
  format: 'srt',
});

async function render(
  results: ExternalSubtitleSearchResult[],
  statuses: ExternalSubtitleProviderStatus[],
  onChoose = vi.fn(),
): Promise<HTMLElement> {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      createElement(ExternalSubtitleSearchResults, {
        downloading: null,
        onChoose,
        results,
        statuses,
      }),
    );
  });
  return host;
}

async function click(node: Element): Promise<void> {
  await act(async () => {
    (node as HTMLElement).click();
  });
}

const statuses: ExternalSubtitleProviderStatus[] = [
  { provider: 'subdl', state: 'missing-key' },
  { provider: 'opensubtitles', state: 'error', code: 'timeout' },
  { provider: 'mysubs', state: 'ok', count: 1 },
  { provider: 'opensubtitles-v3', state: 'empty' },
];

describe('ExternalSubtitleSearchResults', () => {
  it('shows all four provider tabs and defaults to the first one with results', async () => {
    const host = await render([result('mysubs', '1')], statuses);
    const tabs = [...host.querySelectorAll('[role="tab"]')];
    expect(tabs).toHaveLength(4);
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'SubDL: Chưa có key',
      'OpenSubtitles: Hết thời gian chờ.',
      'MySubs: 1 kết quả',
      'OpenSubtitles v3: Không có kết quả',
    ]);
    expect(
      tabs.find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent,
    ).toContain('MySubs');
    expect(host.textContent).toContain('mysubs-1.srt');
    expect(host.textContent).not.toContain('subdl-1.srt');
  });

  it('shows each provider’s own empty/missing-key/error state without results', async () => {
    const host = await render([], statuses);
    expect(host.textContent).toContain('Chưa có key — thêm trong Cài đặt.');
    expect(host.textContent).not.toContain('Hết thời gian chờ.');

    const tabs = [...host.querySelectorAll('[role="tab"]')];
    expect(tabs[0]!.getAttribute('tabindex')).toBe('0');
    expect(tabs[1]!.getAttribute('tabindex')).toBe('-1');
    await click(tabs[1]!);
    expect(host.textContent).toContain('Hết thời gian chờ.');
    expect(host.textContent).not.toContain('Chưa có key — thêm trong Cài đặt.');
    expect(tabs[1]!.getAttribute('tabindex')).toBe('0');
    expect(tabs[0]!.getAttribute('tabindex')).toBe('-1');

    await click(tabs[3]!);
    expect(host.textContent).toContain('Không có kết quả');
  });

  it('chooses primary/secondary for a row and preserves a manual tab across async updates', async () => {
    const onChoose = vi.fn();
    const host = await render(
      [result('subdl', '1'), result('mysubs', '2')],
      [
        { provider: 'subdl', state: 'ok', count: 1 },
        { provider: 'opensubtitles', state: 'error', code: 'timeout' },
        { provider: 'mysubs', state: 'ok', count: 1 },
        { provider: 'opensubtitles-v3', state: 'empty' },
      ],
      onChoose,
    );
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('SubDL');
    await click(
      host.querySelector(
        'button[aria-label="Chọn làm phụ đề chính: subdl-1.srt"]',
      )!,
    );
    expect(onChoose).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'subdl:1' }),
      'primary',
    );

    const tabs = [...host.querySelectorAll('[role="tab"]')];
    await click(tabs[2]!);
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('MySubs');

    // A later async update adds results from another provider: the learner's
    // chosen tab stays put.
    await act(async () => {
      root?.render(
        createElement(ExternalSubtitleSearchResults, {
          downloading: null,
          onChoose,
          results: [
            result('subdl', '1'),
            result('mysubs', '2'),
            result('opensubtitles-v3', '3'),
          ],
          statuses: [
            { provider: 'subdl', state: 'ok', count: 1 },
            { provider: 'opensubtitles', state: 'ok', count: 5 },
            { provider: 'mysubs', state: 'ok', count: 1 },
            { provider: 'opensubtitles-v3', state: 'ok', count: 1 },
          ],
        }),
      );
    });
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('MySubs');
    expect(host.textContent).toContain('mysubs-2.srt');
    expect(host.textContent).not.toContain('opensubtitles-v3-3.srt');
  });

  it('picks the default first tab with results once and does not jump on updates', async () => {
    const host = await render(
      [result('mysubs', '1')],
      [
        { provider: 'subdl', state: 'empty' },
        { provider: 'opensubtitles', state: 'missing-key' },
        { provider: 'mysubs', state: 'ok', count: 1 },
        { provider: 'opensubtitles-v3', state: 'empty' },
      ],
    );
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('MySubs');

    await act(async () => {
      root?.render(
        createElement(ExternalSubtitleSearchResults, {
          downloading: null,
          onChoose: vi.fn(),
          results: [
            result('subdl', '9'),
            result('mysubs', '1'),
          ],
          statuses: [
            { provider: 'subdl', state: 'ok', count: 1 },
            { provider: 'opensubtitles', state: 'missing-key' },
            { provider: 'mysubs', state: 'ok', count: 1 },
            { provider: 'opensubtitles-v3', state: 'empty' },
          ],
        }),
      );
    });
    expect(
      host.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('MySubs');
    expect(host.textContent).toContain('mysubs-1.srt');
  });

  it('starts a fresh search on its first tab with results when mounted anew', async () => {
    await render([result('mysubs', '1')], statuses);
    expect(
      host!.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('MySubs');

    await act(async () => root?.unmount());
    root = null;
    host?.remove();
    const fresh = await render(
      [result('opensubtitles-v3', '3')],
      [
        { provider: 'subdl', state: 'empty' },
        { provider: 'opensubtitles', state: 'missing-key' },
        { provider: 'mysubs', state: 'empty' },
        { provider: 'opensubtitles-v3', state: 'ok', count: 1 },
      ],
    );
    expect(
      fresh.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain('OS v3');
    expect(fresh.textContent).toContain('opensubtitles-v3-3.srt');
  });
});
