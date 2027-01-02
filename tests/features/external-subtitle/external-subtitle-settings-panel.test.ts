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
  createDefaultExternalSubtitleStyle,
  type PageSubtitleStyle,
} from '@/lib/page-subtitle-style';
import {
  pickExternalSubtitleAiSettings,
  type ExternalSubtitleAiSettings,
} from '@/lib/external-subtitle-settings';
import { DEFAULT_SETTINGS } from '@/lib/storage';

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
  ai?: ExternalSubtitleAiSettings;
  styleError?: string | null;
  bottomPercent?: number;
  bottomError?: string | null;
  portalContainer?: HTMLElement | null;
  onBack?: () => void;
  onClose?: () => void;
  onStyleChange?: (style: PageSubtitleStyle) => void;
  onBottomPercentChange?: (bottomPercent: number) => void;
};

const GEMINI_MODEL = {
  id: 'gemini-3.5-flash-lite',
  name: 'Gemini 3.5 Flash-Lite',
  providerId: 'gemini',
  efforts: ['low', 'medium', 'high'],
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  inputPrice: 0.3,
  outputPrice: 2.5,
};

const DEEPSEEK_MODEL = {
  id: 'deepseek-v4.1-flash',
  name: 'DeepSeek V4.1 Flash',
  providerId: 'opencode-go',
  efforts: ['none', 'low', 'high', 'max'],
  baseUrl: 'https://opencode.ai/inference/go/openai/v1',
  inputPrice: null,
  outputPrice: null,
};

function defaultAi(
  overrides: Partial<ExternalSubtitleAiSettings> = {},
): ExternalSubtitleAiSettings {
  return {
    ...pickExternalSubtitleAiSettings(
      {
        ...DEFAULT_SETTINGS,
        aiProvider: 'gemini',
        aiModel: 'gemini-3.5-flash-lite',
        aiManualBaseUrl: '',
      },
      true,
    ),
    ...overrides,
  };
}

async function renderPanel(options: RenderPanelOptions = {}): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const props = {
    enabled: options.enabled ?? true,
    style: options.style ?? createDefaultExternalSubtitleStyle(),
    theme: 'dark' as const,
    providers: options.providers ?? { subdl: false, opensubtitles: false },
    ai: options.ai ?? defaultAi(),
    styleError: options.styleError ?? null,
    bottomPercent: options.bottomPercent ?? 0,
    bottomError: options.bottomError ?? null,
    portalContainer: options.portalContainer ?? undefined,
    onBack: options.onBack ?? (() => {}),
    onClose: options.onClose ?? (() => {}),
    onStyleChange: options.onStyleChange ?? (() => {}),
    onBottomPercentChange: options.onBottomPercentChange ?? (() => {}),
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

async function setRange(input: HTMLInputElement, value: number): Promise<void> {
  const set = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value',
  )!.set!;
  await act(async () => {
    set.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await settle();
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
    expect(host.textContent).toContain('125%');
    expect(host.textContent).toContain('Nền');
    expect(byLabel(host, 'Khôi phục mặc định Dòng chính')).not.toBeNull();
    expect(byLabel(host, 'Khôi phục mặc định Dòng phụ')).not.toBeNull();
    expect(button(host, 'Khôi phục tất cả')).toBeTruthy();
    expect(byLabel(host, 'Xoá phụ đề đã lưu')).not.toBeNull();
    expect(host.textContent).toContain('Phụ đề đã lưu');
    expect(host.textContent).toContain(
      'Xoá phụ đề và lệch thời gian đã lưu trên máy này.',
    );
    expect(button(host, 'Xoá phụ đề')).toBeTruthy();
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
    expect(lineReset.en).toEqual(createDefaultExternalSubtitleStyle().en);
    expect(lineReset.en.sizePercent).toBe(125);
    expect(lineReset.vi).toEqual(custom.vi);
    expect(lineReset.background).toEqual(custom.background);

    onStyleChange.mockClear();
    await click(button(host, 'Khôi phục tất cả'));
    expect(onStyleChange).toHaveBeenCalledWith(
      createDefaultExternalSubtitleStyle(),
    );
    expect(
      (onStyleChange.mock.calls[0]?.[0] as PageSubtitleStyle).en.sizePercent,
    ).toBe(125);
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('edits the overlay bottom position live in the preview and resets to 0%', async () => {
    const onBottomPercentChange = vi.fn();
    const host = await renderPanel({
      bottomPercent: 25,
      onBottomPercentChange,
    });

    expect(host.textContent).toContain('Cách đáy video');
    expect(host.textContent).toContain('25%');
    const previewBar = host.querySelector<HTMLElement>('[data-riff-preview-bar]');
    expect(previewBar?.style.bottom).toBe('25%');
    const reset = byLabel(host, 'Đặt lại cách đáy video về 0%');
    expect(reset?.hasAttribute('disabled')).toBe(false);

    const slider =
      host.querySelector<HTMLInputElement>(
        'input[aria-label="Cách đáy video (%)"]',
      ) ??
      (byLabel(host, 'Cách đáy video (%)') as HTMLInputElement | null);
    expect(slider).not.toBeNull();
    expect(slider?.type).toBe('range');
    expect(slider?.min).toBe('0');
    expect(slider?.max).toBe('50');
    expect(slider?.step).toBe('1');
    await setRange(slider!, 15);
    expect(onBottomPercentChange).toHaveBeenCalledWith(15);

    await click(reset);
    expect(onBottomPercentChange).toHaveBeenLastCalledWith(0);
  });

  it('shows the bottom position at 0% with reset disabled and surfaces save errors', async () => {
    const host = await renderPanel({
      bottomPercent: 0,
      bottomError: 'Không lưu được vị trí đáy. Thử lại.',
    });
    const previewBar = host.querySelector<HTMLElement>('[data-riff-preview-bar]');
    expect(previewBar?.style.bottom).toBe('0%');
    expect(
      byLabel(host, 'Đặt lại cách đáy video về 0%')?.hasAttribute('disabled'),
    ).toBe(true);
    expect(host.textContent).toContain('Không lưu được vị trí đáy. Thử lại.');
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
          style: createDefaultExternalSubtitleStyle(),
          theme: 'dark',
          providers: { subdl: true, opensubtitles: false },
          ai: defaultAi(),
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
          style: createDefaultExternalSubtitleStyle(),
          theme: 'dark',
          providers: { subdl: true, opensubtitles: false },
          ai: defaultAi(),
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

describe('ExternalSubtitleSettingsPanel Dịch AI group (#288)', () => {
  it('shows a dedicated static provider/model/effort without any catalog request', async () => {
    const host = await renderPanel();

    expect(host.textContent).toContain('Dịch AI');
    expect(host.textContent).toContain('Cấu hình riêng cho phụ đề ngoài');
    expect(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'Theo tab AI',
    );
    expect(host.textContent).toContain('Đang dùng Google Gemini');
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'Gemini 3.5 Flash-Lite',
    );
    expect(
      byLabel(host, 'Mức suy nghĩ Dịch AI cho phụ đề ngoài')!.textContent,
    ).toContain('Thấp');
    expect(host.textContent).toContain('Dùng key Google Gemini.');
    expect(
      sendMessage.mock.calls.some(
        (call) =>
          (call[0] as { type?: string }).type === 'EXTERNAL_SUBTITLE_AI_CATALOG',
      ),
    ).toBe(false);
  });

  it('points to Cài đặt → AI when the dedicated provider has no key', async () => {
    const host = await renderPanel({
      ai: defaultAi({
        configured: false,
        keyConfigured: false,
        needsKey: true,
      }),
    });

    expect(host.textContent).toContain(
      'Chưa có key Google Gemini. Thêm key ở Cài đặt → AI.',
    );
  });

  it('uses the manual endpoint’s own Model ID field and saves it via the background', async () => {
    const host = await renderPanel({
      ai: {
        ...defaultAi({
          provider: 'manual',
          providerLabel: 'Tự cấu hình (OpenAI-compatible)',
          providerChoice: 'manual',
          aiProvider: 'gemini',
          aiModel: 'gemini-3.5-flash-lite',
          aiManualBaseUrl: 'https://api.example.com/v1',
          manualConfigured: true,
          keyConfigured: false,
          needsKey: false,
          configured: true,
        }),
        providerChoice: 'manual',
        aiProvider: 'gemini',
        aiModel: 'gemini-3.5-flash-lite',
        aiManualBaseUrl: 'https://api.example.com/v1',
        manualConfigured: true,
        configured: false,
      },
    });

    expect(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'Tự cấu hình',
    );
    expect(
      byLabel(host, 'Mức suy nghĩ Dịch AI cho phụ đề ngoài'),
    ).toBeNull();
    expect(host.textContent).toContain('Nhập Model ID để dùng.');
    const input = byLabel(
      host,
      'Model ID Dịch AI cho phụ đề ngoài',
    ) as HTMLInputElement;
    await type(input, 'local-model');
    await click(byLabel(host, 'Dùng Model ID cho Dịch AI'));
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SET_EXTERNAL_SUBTITLE_AI',
      provider: 'manual',
      model: 'local-model',
      effort: '',
    });
  });

  it('shows offline model choices for a dynamic provider and sends nothing until the explicit catalog button', async () => {
    const host = await renderPanel({
      ai: defaultAi({
        provider: 'opencode-go',
        providerLabel: 'OpenCode Go',
        providerChoice: 'opencode-go',
        keyConfigured: true,
        needsKey: false,
        configured: true,
      }),
    });
    await settle();

    expect(
      sendMessage.mock.calls.some(
        (call) =>
          (call[0] as { type?: string }).type === 'EXTERNAL_SUBTITLE_AI_CATALOG',
      ),
    ).toBe(false);
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'deepseek-v4.1-flash',
    );
    expect(
      byLabel(host, 'Mức suy nghĩ Dịch AI cho phụ đề ngoài'),
    ).toBeNull();
    expect(host.textContent).toContain('Dùng key OpenCode Go.');

    responseQueue.push({ ok: true, models: [DEEPSEEK_MODEL] });
    await click(byLabel(host, 'Tải danh sách model Dịch AI'));
    await settle();
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'EXTERNAL_SUBTITLE_AI_CATALOG',
      provider: 'opencode-go',
    });
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'DeepSeek V4.1 Flash',
    );
    expect(
      byLabel(host, 'Mức suy nghĩ Dịch AI cho phụ đề ngoài')!.textContent,
    ).toContain('Thấp');
    expect(
      byLabel(host, 'Tải danh sách model Dịch AI'),
    ).toBeNull();

    // Switching away and back reuses the loaded catalog without refetching.
    await click(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài'));
    const gemini = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (node) => node.textContent!.includes('Google Gemini'),
    );
    responseQueue.push({ ok: true });
    await click(gemini!);
    await settle();
    await click(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài'));
    const opencode = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (node) => node.textContent!.includes('OpenCode Go'),
    );
    responseQueue.push({ ok: true });
    await click(opencode!);
    await settle();
    expect(
      sendMessage.mock.calls.filter(
        (call) =>
          (call[0] as { type?: string }).type === 'EXTERNAL_SUBTITLE_AI_CATALOG',
      ),
    ).toHaveLength(1);
    expect(byLabel(host, 'Tải danh sách model Dịch AI')).toBeNull();
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'DeepSeek V4.1 Flash',
    );
  });

  it('shows an error after an explicit catalog request and retries only on tap', async () => {
    const host = await renderPanel({
      ai: defaultAi({
        provider: 'opencode-go',
        providerLabel: 'OpenCode Go',
        providerChoice: 'opencode-go',
        keyConfigured: true,
        needsKey: false,
        configured: true,
      }),
    });
    await settle();
    expect(host.textContent).not.toContain('Không tải được danh sách model.');

    responseQueue.push({ ok: false, error: 'network' });
    await click(byLabel(host, 'Tải danh sách model Dịch AI'));
    await settle();
    expect(host.textContent).toContain('Không tải được danh sách model.');
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'deepseek-v4.1-flash',
    );

    responseQueue.push({ ok: true, models: [DEEPSEEK_MODEL] });
    await click(byLabel(host, 'Tải lại danh sách model Dịch AI'));
    await settle();
    expect(byLabel(host, 'Model Dịch AI cho phụ đề ngoài')!.textContent).toContain(
      'DeepSeek V4.1 Flash',
    );
    expect(
      sendMessage.mock.calls.filter(
        (call) =>
          (call[0] as { type?: string }).type === 'EXTERNAL_SUBTITLE_AI_CATALOG',
      ),
    ).toHaveLength(2);
  });

  it('saves a provider choice through a background message without loading a catalog', async () => {
    responseQueue.push({ ok: true });
    const host = await renderPanel();
    await click(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài'));
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
      (node) => node.textContent!.includes('OpenCode Go'),
    );
    expect(option).toBeTruthy();
    await click(option);
    await settle();
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'SET_EXTERNAL_SUBTITLE_AI',
      provider: 'opencode-go',
      model: '',
      effort: '',
    });
    expect(
      sendMessage.mock.calls.some(
        (call) =>
          (call[0] as { type?: string }).type === 'EXTERNAL_SUBTITLE_AI_CATALOG',
      ),
    ).toBe(false);
    expect(host.textContent).toContain('Tải danh sách model');
  });

  it('portals select options into the popover shadow container', async () => {
    const portalTarget = document.createElement('div');
    document.body.appendChild(portalTarget);
    try {
      const host = await renderPanel({ portalContainer: portalTarget });
      await click(byLabel(host, 'Provider Dịch AI cho phụ đề ngoài'));
      const option = [...portalTarget.querySelectorAll<HTMLElement>('[role="option"]')].find(
        (node) => node.textContent!.includes('OpenCode Go'),
      );
      expect(option).toBeTruthy();
      expect(host.querySelector('[role="option"]')).toBeNull();
    } finally {
      portalTarget.remove();
    }
  });
});
