// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExternalSubtitleSettings } from '@/features/external-subtitle/components/ExternalSubtitleSettings';

type ChangedListener = (
  changes: Record<string, unknown>,
  area: string,
) => void;

let root: Root | null = null;
let container: HTMLElement | null = null;
let store: Map<string, unknown>;
let changedListeners: Set<ChangedListener>;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  store = new Map();
  changedListeners = new Set();
  const area = {
    get: async (keys?: string | string[] | null) => {
      if (keys === null || keys === undefined) {
        return Object.fromEntries(store);
      }
      const list = typeof keys === 'string' ? [keys] : keys;
      return Object.fromEntries(
        list.filter((key) => store.has(key)).map((key) => [key, store.get(key)]),
      );
    },
    set: async (items: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(items)) {
        store.set(key, structuredClone(value));
      }
    },
    remove: async (keys: string | string[]) => {
      for (const key of [keys].flat()) store.delete(key);
    },
    getBytesInUse: async () => 0,
    setAccessLevel: async () => {},
  };
  vi.stubGlobal('chrome', {
    storage: {
      local: area,
      onChanged: {
        addListener: (listener: ChangedListener) => {
          changedListeners.add(listener);
        },
        removeListener: (listener: ChangedListener) => {
          changedListeners.delete(listener);
        },
      },
    },
    runtime: {
      sendMessage: async () => ({ ok: true }),
    },
  });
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

async function renderSection(): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(ExternalSubtitleSettings, {
        enabled: true,
        onChange: () => {},
      }),
    );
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
  const header = button(host, 'Nguồn phụ đề online');
  expect(header).toBeDefined();
  await act(async () => {
    header!.click();
  });
}

describe('ExternalSubtitleSettings online sources (#285)', () => {
  it('keeps the online sources group compact and collapsible until opened', async () => {
    const host = await renderSection();
    expect(host.textContent).toContain('Phụ đề ngoài');
    expect(host.textContent).toContain('Nguồn phụ đề online');
    expect(byLabel(host, 'API key SubDL')).toBeNull();
    expect(byLabel(host, 'API key OpenSubtitles')).toBeNull();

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
  });

  it('saves and clears provider keys locally, masked and without echoing them', async () => {
    const host = await renderSection();
    await expandSources(host);

    const input = byLabel(host, 'API key SubDL') as HTMLInputElement;
    await type(input, 'test-subdl-key');
    expect(input.type).toBe('password');
    await act(async () => {
      byLabel(host, 'Hiện API key SubDL')!.click();
    });
    expect((byLabel(host, 'API key SubDL') as HTMLInputElement).type).toBe(
      'text',
    );

    await act(async () => {
      button(host, 'Lưu API key SubDL')!.click();
    });
    await settle();

    expect(store.get('subdl:key')).toBe('test-subdl-key');
    expect(host.textContent).toContain('Đã lưu');
    expect(host.textContent).not.toContain('test-subdl-key');
    expect((byLabel(host, 'API key SubDL') as HTMLInputElement).value).toBe('');

    await act(async () => {
      byLabel(host, 'Xoá API key SubDL')!.click();
    });
    await settle();
    expect(store.has('subdl:key')).toBe(false);
    expect(host.textContent).not.toContain('Đã lưu');
  });

  it('reads existing key presence and refreshes when another window changes it', async () => {
    store.set('opensubtitles:key', 'existing-key');
    const host = await renderSection();
    await expandSources(host);
    expect(host.textContent).toContain('Đã lưu');
    expect(host.textContent).not.toContain('existing-key');

    await act(async () => {
      store.delete('opensubtitles:key');
      for (const listener of changedListeners) {
        listener({ 'opensubtitles:key': { oldValue: 'existing-key' } }, 'local');
      }
    });
    await settle();
    expect(host.textContent).not.toContain('Đã lưu');
  });
});
