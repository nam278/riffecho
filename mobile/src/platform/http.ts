export type NativeHttpResponse = {
  status: number;
  headers: Record<string, string>;
  data: string;
};

export type NativeHttpClient = {
  request(options: {
    url: string;
    method: string;
    headers: Record<string, string>;
    data?: string;
  }): Promise<NativeHttpResponse>;
};

/** Statuses a `Response` may not carry a body for. */
export const EMPTY_BODY_STATUSES = new Set([204, 205, 304]);

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? abortError();
}

async function readBody(body: BodyInit): Promise<string> {
  if (typeof body === 'string') return body;
  throw new TypeError('nativeFetch only supports string bodies');
}

function toResponse(native: NativeHttpResponse): Response {
  return new Response(
    EMPTY_BODY_STATUSES.has(native.status)
      ? null
      : new TextEncoder().encode(native.data),
    {
      status: native.status,
      headers: native.headers,
    },
  );
}

export function createNativeFetch(client: NativeHttpClient): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request =
      typeof Request !== 'undefined' && input instanceof Request ? input : null;
    const url = request ? request.url : String(input);
    const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers ?? request?.headers);
    const signal = init?.signal ?? request?.signal ?? null;

    if (signal?.aborted) throw abortReason(signal);

    const data =
      init?.body !== undefined && init.body !== null
        ? await readBody(init.body)
        : request
          ? await request.text()
          : undefined;

    // A signal can abort while a Request body is being read. Re-check before
    // starting the native request so it never runs after an abort.
    if (signal?.aborted) throw abortReason(signal);

    const pending = client.request({
      url,
      method,
      headers: Object.fromEntries(headers.entries()),
      ...(data !== undefined ? { data } : {}),
    });

    if (!signal) {
      return toResponse(await pending);
    }

    const native = await new Promise<NativeHttpResponse>((resolve, reject) => {
      if (signal.aborted) {
        reject(abortReason(signal));
        return;
      }
      const onAbort = () => reject(abortReason(signal));
      signal.addEventListener('abort', onAbort, { once: true });
      pending.then(
        (response) => {
          signal.removeEventListener('abort', onAbort);
          resolve(response);
        },
        (error) => {
          signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });

    return toResponse(native);
  }) as typeof fetch;
}
