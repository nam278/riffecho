// @vitest-environment happy-dom
/**
 * #287 recovery toggle: main Settings keeps only the compact "Phụ đề ngoài"
 * switch (wired to Settings.externalSubtitle); style, provider keys and clear
 * saved live in the popover settings view.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingsContent } from '@/features/settings/components/SettingsContent';
import { createDefaultPageSubtitleStyle } from '@/lib/page-subtitle-style';
import { createDefaultTranscriptStyle } from '@/lib/transcript-style';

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

describe('Settings → Hiển thị → Phụ đề external recovery toggle (#287)', () => {
  it('renders only the compact external toggle and no popover-only controls', async () => {
    const onExternalSubtitleChange = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        createElement(SettingsContent, {
          autoScroll: true,
          btw: { enabled: false, setEnabled: () => {}, systemPrompt: '', setSystemPrompt: () => {}, resetSystemPrompt: () => {} },
          dictationGame: true,
          dictationGameLibrary: { available: false, summary: '', open: () => {} },
          dictationIgnoreEdgeExtras: true,
          externalSubtitle: true,
          lookup: { enabled: false } as never,
          onAutoScrollChange: () => {},
          onClearAiCache: async () => {},
          onDictationGameChange: () => {},
          onDictationIgnoreEdgeExtrasChange: () => {},
          onExternalSubtitleChange,
          onPageSubtitleChange: () => {},
          onPageSubtitleInVideoChange: () => {},
          onPageSubtitleStyleChange: () => {},
          onSelectTab: () => {},
          onThemeChange: () => {},
          onThemeStyleChange: () => {},
          onTranscriptStyleChange: () => {},
          pageSubtitle: false,
          pageSubtitleInVideo: false,
          pageSubtitleStyle: createDefaultPageSubtitleStyle(),
          resolvedTheme: 'light',
          speaking: { preferAi: false } as never,
          tab: 'display',
          theme: 'light',
          themeStyle: 'notebook',
          transcriptStyle: createDefaultTranscriptStyle(),
          translation: {
            enabled: false,
            source: 'auto',
            status: 'ready',
            label: '',
            hint: null,
            action: null,
            progress: null,
            preferVietnameseCaptions: true,
            preferAiOverOnDevice: false,
            setEnabled: () => {},
            setSource: () => {},
            setPreferVietnameseCaptions: () => {},
            setPreferAiOverOnDevice: () => {},
            download: () => {},
            retry: () => {},
          },
          visitedTabs: new Set(['display']),
        }),
      );
    });

    expect(container.textContent).toContain('Phụ đề ngoài');
    expect(container.textContent).not.toContain('Nguồn phụ đề online');
    expect(container.textContent).not.toContain('Xoá phụ đề đã lưu');
    expect(container.textContent).not.toContain('API key SubDL');
    expect(container.textContent).not.toContain('Dòng chính');

    const title = [...container.querySelectorAll('label span')].find(
      (node) => node.textContent === 'Phụ đề ngoài',
    );
    expect(title).toBeTruthy();
    const toggle = container.querySelector<HTMLElement>(
      `[role="switch"][aria-labelledby="${title!.id}"]`,
    );
    expect(toggle).toBeTruthy();
    await act(async () => {
      toggle!.click();
    });
    expect(onExternalSubtitleChange).toHaveBeenCalledWith(false);
  });
});
