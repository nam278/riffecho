// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GEMINI_PROVIDER,
  OPENCODE_GO_PROVIDER,
  type AiProvider,
} from '@riff/lib/ai';

import { useAiUsage, type AiUsageController } from '@/state/use-ai-usage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const USAGE_PAYLOAD = {
  usage: {
    rolling: {
      status: 'ok',
      percent: 12,
      resetsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
    weekly: {
      status: 'ok',
      percent: 34,
      resetsAt: new Date(Date.now() + 24 * 60 * 60_000).toISOString(),
    },
  },
};

let latest: AiUsageController | null = null;
const roots: Root[] = [];

function Probe(props: {
  provider: AiProvider;
  storage: { getAiKey: (providerId: string) => Promise<string | null> };
  keyConfigured: boolean;
  fetchImpl: typeof fetch;
  onKeyMissing?: (configured: boolean) => void;
}) {
  latest = useAiUsage(props);
  return null;
}

async function mount(
  overrides: Partial<Parameters<typeof Probe>[0]> = {},
) {
  const storage = overrides.storage ?? {
    getAiKey: vi.fn(async () => 'secret-key'),
  };
  const fetchImpl =
    overrides.fetchImpl ??
    vi.fn(async () =>
      new Response(JSON.stringify(USAGE_PAYLOAD), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(Probe, {
        provider: overrides.provider ?? OPENCODE_GO_PROVIDER,
        storage,
        keyConfigured: overrides.keyConfigured ?? true,
        fetchImpl: fetchImpl as typeof fetch,
        onKeyMissing: overrides.onKeyMissing,
      }),
    );
  });
  await settle();
  return { root, storage, fetchImpl: fetchImpl as ReturnType<typeof vi.fn> };
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
}

async function unmountRoot(root: Root) {
  const index = roots.indexOf(root);
  if (index !== -1) roots.splice(index, 1);
  await act(async () => {
    root.unmount();
  });
}

beforeEach(() => {
  latest = null;
});

afterEach(async () => {
  while (roots.length > 0) {
    const root = roots.pop() as Root;
    await act(async () => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useAiUsage', () => {
  it('fetches the usage meters once for OpenCode Go with a configured key', async () => {
    const { storage, fetchImpl } = await mount();

    expect(storage.getAiKey).toHaveBeenCalledWith('opencode-go');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      'https://opencode.ai/inference/go/v1/usage',
    );
    expect(
      (fetchImpl.mock.calls[0]?.[1] as RequestInit).headers,
    ).toMatchObject({ Authorization: 'Bearer secret-key' });
    expect(latest?.status).toBe('ready');
    expect(latest?.usage?.rolling?.percent).toBe(12);
    expect(latest?.usage?.weekly?.percent).toBe(34);
    expect(latest?.usage?.rolling?.resetsAt).not.toBeNull();
    expect(latest?.usage?.monthly).toBeNull();
  });

  it('skips the request for a provider without a usage endpoint', async () => {
    const { fetchImpl } = await mount({ provider: GEMINI_PROVIDER });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(latest?.status).toBe('idle');
    expect(latest?.usage).toBeNull();
  });

  it('skips the request while no key is configured', async () => {
    const { fetchImpl } = await mount({ keyConfigured: false });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(latest?.status).toBe('idle');
  });

  it('treats a vanished stored key as not configured', async () => {
    const onKeyMissing = vi.fn();
    const { fetchImpl } = await mount({
      storage: { getAiKey: vi.fn(async () => null) },
      onKeyMissing,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(onKeyMissing).toHaveBeenCalledWith(false);
    expect(latest?.status).toBe('ready');
    expect(latest?.error).toBe('not-configured');
  });

  it('surfaces an unauthorized response and retries on refresh', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'bad key' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(USAGE_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    await mount({ fetchImpl: fetchImpl as unknown as typeof fetch });

    expect(latest?.status).toBe('error');
    expect(latest?.error).toBe('unauthorized');
    expect(latest?.usage).toBeNull();

    await act(async () => {
      latest?.refresh();
    });
    await settle();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(latest?.status).toBe('ready');
    expect(latest?.error).toBeNull();
  });

  it('drops the snapshot and ignores a late response on provider change', async () => {
    let resolveFetch: ((response: Response) => void) | null = null;
    const fetchImpl = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    const { root, storage } = await mount({
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(latest?.status).toBe('loading');

    await act(async () => {
      root.render(
        createElement(Probe, {
          provider: GEMINI_PROVIDER,
          storage,
          keyConfigured: true,
          fetchImpl: fetchImpl as unknown as typeof fetch,
        }),
      );
    });
    await act(async () => {
      resolveFetch?.(
        new Response(JSON.stringify(USAGE_PAYLOAD), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    });
    await settle();

    expect(latest?.status).toBe('idle');
    expect(latest?.usage).toBeNull();
  });

  it('aborts an in-flight request on unmount', async () => {
    const signals: AbortSignal[] = [];
    const aborts: true[] = [];
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        const signal = init?.signal;
        if (signal !== undefined && signal !== null) signals.push(signal);
        return new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            aborts.push(true);
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      },
    );
    const { root } = await mount({
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(latest?.status).toBe('loading');
    expect(signals[0]?.aborted).toBe(false);

    await unmountRoot(root);

    expect(signals[0]?.aborted).toBe(true);
    expect(aborts).toEqual([true]);
  });
});
