// @vitest-environment happy-dom
/**
 * In-popover external-subtitle settings (#287): the settings present in the
 * popover, style controls reuse the shared page-subtitle cards, keys/settings
 * go through background messages and never echo stored keys back into the DOM.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSettingsPanel } from '@/features/external-subtitle/components/ExternalSubtitleSettingsPanel';
import {
  createDefaultPageSubtitleStyle,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let root: Root | null = null;
let container: HTMLElement | null = null;
let sendMessage: ReturnType<typeof vi.fn>;
let responseQueue: unknown[];

beforeEach(() => {
  responseQueue = [];
  sendMessage = vi.fn(async (message: unknown) => {
    void message;
    if (responseQueue.length > 0) {
      return responseQueue.shift();
    }
    return { ok: true };
  });
  vi.stubGlobal('chrome', { runtime: { sendMessage } });
});

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  container?.remove();
  container = null;
  vi.unstubAllGlobals();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

type RenderPanelOptions = {
  enabled?: boolean;
  style?: PageSubtitleStyle;
  providers?: { subdl: boolean; opensubtitles: boolean };
  styleError?: string | null;
  onBack?: () => void;
  onClose?: () => void;
  onStyleChange?: (style: PageSubtitleStyle) => void;
};

async function renderPanel(options: RenderPanelOptions = {}): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const props = {
    enabled: options.enabled ?? true,
    style: options.style ?? createDefaultPageSubtitleStyle(),
    theme: 'dark' as const,
    providers: options.providers ?? { subdl: false, opensubtitles: false },
    styleError: options.styleError ?? null,
    onBack: options.onBack ?? (() => {}),
    onClose: options.onClose ?? (() => {}),
    onStyleChange: options.onStyleChange ?? (() => {}),
  };
  await act(async () => {
    root?.render(createElement(ExternalSubtitleSettingsPanel, props));
  });
  await settle();
  return container;
}

const byLabel = (host: HTMLElement, label: string) =>
  host.querySelector<HTMLElement>(`[aria-label="${label}"]`);

const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll('button')].find(
    (node) =>
      node.textContent!.trim() === label ||
      node.getAttribute('aria-label') === label,
  );

async function click(node: HTMLElement | undefined | null): Promise<void> {
  expect(node).toBeTruthy();
  await act(async () => {
    node!.click();
  });
  await settle();
}

async function type(input: HTMLInputElement, value: string): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function expandSources(host: HTMLElement): Promise<void> {
  await click(button(host, 'Nguồn phụ đề online'));
}

describe('ExternalSubtitleSettingsPanel (#287)', () => {
  it('renders compact grouped settings in the popover with sources collapsed', async () => {
    const host = await renderPanel();

    expect(host.textContent).toContain('Cài đặt phụ đề ngoài');
    expect(host.textContent).toContain('Nút “Phụ đề” trên video');
    expect(byLabel(host, 'Xem trước phụ đề ngoài')).not.toBeNull();
    expect(host.textContent).toContain('Dòng chính');
    expect(host.textContent).toContain('Dòng phụ');
    expect(host.textContent).toContain('Nền');
    expect(byLabel(host, 'Khôi phục mặc định Dòng chính')).not.toBeNull();
    expect(byLabel(host, 'Khôi phục mặc định Dòng phụ')).not.toBeNull();
    expect(button(host, 'Khôi phục tất cả')).toBeTruthy();
    expect(button(host, 'Xoá phụ đề đã lưu')).toBeTruthy();
    expect(host.textContent).toContain('Nguồn phụ đề online');
    expect(byLabel(host, 'API key SubDL')).toBeNull();
    expect(byLabel(host, 'API key OpenSubtitles')).toBeNull();
  });

  it('resets only the chosen line or all external styles through the shared helpers', async () => {
    const custom: PageSubtitleStyle = {
      en: {
        fontFamily: 'serif',
        fontWeight: 800,
        italic: true,
        color: '#ffcc00',
        sizePercent: 120,
        shadow: 20,
        edge: 'outline',
      },
      vi: {
        fontFamily: 'mono',
        fontWeight: 400,
        italic: false,
        color: 'auto',
        sizePercent: 90,
        shadow: 'auto',
        edge: 'auto',
      },
      background: { mode: 'custom', color: '#112233', opacity: 70 },
    };
    const onStyleChange = vi.fn();
    const host = await renderPanel({ style: custom, onStyleChange });

    await click(byLabel(host, 'Khôi phục mặc định Dòng chính'));
    const lineReset = onStyleChange.mock.calls[0]?.[0] as PageSubtitleStyle;
    expect(lineReset.en).toEqual(createDefaultPageSubtitleStyle().en);
    expect(lineReset.vi).toEqual(custom.vi);
    expect(lineReset.background).toEqual(custom.background);

    onStyleChange.mockClear();
    await click(button(host, 'Khôi phục tất cả'));
    expect(onStyleChange).toHaveBeenCalledWith(createDefaultPageSubtitleStyle());
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('saves and clears online-source keys as masked messages without echoing them', async () => {
    const host = await renderPanel();
    await expandSources(host);

    const subdl = byLabel(host, 'API key SubDL') as HTMLInputElement;
    const os = byLabel(host, 'API key OpenSubtitles') as HTMLInputElement;
    expect(subdl.type).toBe('password');
    expect(os.type).toBe('password');
    expect(host.textContent).toContain('MySubs');
    expect(host.textContent).toContain('OpenSubtitles v3');
    expect(host.textContent).toContain('không cần key');
    expect(host.textContent).toContain('lưu trên máy');
    const links = [...host.querySelectorAll('a')].map((link) => link.href);
    expect(links.some((href) => href.includes('subdl.com'))).toBe(true);
    expect(links.some((href) => href.includes('opensubtitles.com'))).toBe(true);

    await type(subdl, 'test-subdl-key');
    expect(subdl.type).toBe('password');
    await click(byLabel(host, 'Hiện API key SubDL'));
    expect((byLabel(host, 'API key SubDL') as HTMLInputElement).type).toBe(
      'text',
    );

    await click(byLabel(host, 'Lưu API key SubDL'));
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SET_EXTERNAL_SUBTITLE_KEY',
      provider: 'subdl',
      key: 'test-subdl-key',
    });
    expect(
      (byLabel(host, 'API key SubDL') as HTMLInputElement).value,
    ).toBe('');
    expect(host.textContent).not.toContain('test-subdl-key');

    // The background broadcast flips the configured flag; the field shows it
    // without ever putting the stored key back into the DOM.
    await act(async () => {
      root?.render(
        createElement(ExternalSubtitleSettingsPanel, {
          enabled: true,
          style: createDefaultPageSubtitleStyle(),
          theme: 'dark',
          providers: { subdl: true, opensubtitles: false },
          styleError: null,
          onBack: () => {},
          onClose: () => {},
          onStyleChange: () => {},
        }),
      );
    });
    await settle();
    expect(host.textContent).toContain('Đã lưu');

    sendMessage.mockClear();
    await click(byLabel(host, 'Xoá API key SubDL'));
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'CLEAR_EXTERNAL_SUBTITLE_KEY',
      provider: 'subdl',
    });
  });

  it('reflects configured flags from the background slice and clears saved subtitles', async () => {
    const host = await renderPanel();
    await expandSources(host);
    expect(host.textContent).not.toContain('Đã lưu');
    await act(async () => {
      root?.render(
        createElement(ExternalSubtitleSettingsPanel, {
          enabled: true,
          style: createDefaultPageSubtitleStyle(),
          theme: 'dark',
          providers: { subdl: true, opensubtitles: false },
          styleError: null,
          onBack: () => {},
          onClose: () => {},
          onStyleChange: () => {},
        }),
      );
    });
    await settle();
    expect(host.textContent).toContain('Đã lưu');
    expect(byLabel(host, 'Xoá API key SubDL')).not.toBeNull();

    sendMessage.mockClear();
    await click(button(host, 'Xoá phụ đề đã lưu'));
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED',
    });
    expect(host.textContent).toContain('Đã xoá phụ đề đã lưu.');
  });

  it('sends the global enabled toggle message and surfaces a failure', async () => {
    const host = await renderPanel({ enabled: true });
    const toggle = host.querySelector<HTMLElement>('[role="switch"]');
    expect(toggle).not.toBeNull();
    await click(toggle);

    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SET_EXTERNAL_SUBTITLE_ENABLED',
      enabled: false,
    });

    responseQueue.push({ ok: false, error: 'unavailable' });
    sendMessage.mockClear();
    await click(host.querySelector<HTMLElement>('[role="switch"]'));
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SET_EXTERNAL_SUBTITLE_ENABLED',
      enabled: false,
    });
    expect(host.textContent).toContain('Không lưu được cài đặt. Thử lại.');
  });
});
