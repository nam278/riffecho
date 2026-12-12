import { describe, expect, it, vi } from 'vitest';
import {
  createNativeFetch,
  type NativeHttpClient,
  type NativeHttpResponse,
} from '@/platform/http';

function client(
  response: NativeHttpResponse,
): NativeHttpClient & { request: ReturnType<typeof vi.fn> } {
  return { request: vi.fn().mockResolvedValue(response) } as never;
}

describe('createNativeFetch', () => {
  it('returns a Response with status, text and content-type', async () => {
    const native = client({
      status: 200,
      headers: { 'content-type': 'application/json' },
      data: '{"ok":true}',
    });
    const fetchImpl = createNativeFetch(native);

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    expect(await response.text()).toBe('{"ok":true}');
    expect(native.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/data',
        method: 'GET',
      }),
    );
  });

  it('keeps a non-2xx response instead of throwing', async () => {
    const fetchImpl = createNativeFetch(
      client({ status: 403, headers: {}, data: 'blocked' }),
    );

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(403);
    expect(response.ok).toBe(false);
    expect(await response.text()).toBe('blocked');
  });

  it('passes a Request method, headers and body through', async () => {
    const native = client({ status: 200, headers: {}, data: 'ok' });
    const fetchImpl = createNativeFetch(native);
    const request = new Request('https://example.com/player', {
      method: 'POST',
      headers: { 'x-riff': '1' },
      body: '{"videoId":"abc"}',
    });

    await fetchImpl(request);

    expect(native.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/player',
        method: 'POST',
        data: '{"videoId":"abc"}',
        headers: expect.objectContaining({ 'x-riff': '1' }),
      }),
    );
  });

  it('uppercases the method and passes an init body through', async () => {
    const native = client({ status: 200, headers: {}, data: 'ok' });
    const fetchImpl = createNativeFetch(native);

    await fetchImpl('https://example.com/player', {
      method: 'post',
      headers: { 'x-riff': '1' },
      body: '{"videoId":"abc"}',
    });

    expect(native.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/player',
        method: 'POST',
        data: '{"videoId":"abc"}',
        headers: expect.objectContaining({ 'x-riff': '1' }),
      }),
    );
  });

  it('returns an empty body for 204', async () => {
    const fetchImpl = createNativeFetch(
      client({ status: 204, headers: {}, data: '' }),
    );

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
  });

  it('keeps a missing content-type and an empty 200 body usable', async () => {
    const fetchImpl = createNativeFetch(
      client({ status: 200, headers: {}, data: '' }),
    );

    const response = await fetchImpl('https://example.com/data');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBeNull();
    expect(await response.text()).toBe('');
  });

  it('rejects with AbortError when the signal aborts', async () => {
    const native: NativeHttpClient = {
      request: () => new Promise(() => {}),
    };
    const fetchImpl = createNativeFetch(native);
    const controller = new AbortController();

    const pending = fetchImpl('https://example.com/slow', {
      signal: controller.signal,
    });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('does not start the native request if the signal aborts during body read', async () => {
    const native = client({ status: 200, headers: {}, data: 'ok' });
    const fetchImpl = createNativeFetch(native);
    const controller = new AbortController();
    const request = new Request('https://example.com/player', {
      method: 'POST',
      body: '{"videoId":"abc"}',
    });

    const pending = fetchImpl(request, { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(native.request).not.toHaveBeenCalled();
  });

  it('preserves a timeout reason from the signal', async () => {
    const native: NativeHttpClient = {
      request: () => new Promise(() => {}),
    };
    const fetchImpl = createNativeFetch(native);

    await expect(
      fetchImpl('https://example.com/slow', { signal: AbortSignal.timeout(1) }),
    ).rejects.toMatchObject({ name: 'TimeoutError' });
  });

  it('rejects with a network error when the native call rejects', async () => {
    const native: NativeHttpClient = {
      request: vi.fn().mockRejectedValue(new Error('no network')),
    };
    const fetchImpl = createNativeFetch(native);

    await expect(fetchImpl('https://example.com/data')).rejects.toThrow(
      'no network',
    );
  });
});
