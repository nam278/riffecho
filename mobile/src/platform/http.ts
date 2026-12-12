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

const EMPTY_BODY_STATUSES = new Set([204, 205, 304]);

function abortError(): DOMException {
  return new DOMException('Aborted', 'AbortError');
}

async function readBody(body: BodyInit): Promise<string> {
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (typeof Blob !== 'undefined' && body instanceof Blob) return body.text();
  if (body instanceof ArrayBuffer) return new TextDecoder().decode(body);
  if (ArrayBuffer.isView(body)) {
    return new TextDecoder().decode(
      new Uint8Array(body.buffer, body.byteOffset, body.byteLength),
    );
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    throw new TypeError('nativeFetch does not support FormData bodies');
  }
  return String(body);
}

function toResponse(native: NativeHttpResponse): Response {
  return new Response(
    EMPTY_BODY_STATUSES.has(native.status) ? null : native.data,
    {
      status: native.status,
      headers: native.headers,
    },
  );
}

export function createNativeFetch(client: NativeHttpClient): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = typeof Request !== 'undefined' && input instanceof Request
      ? input
      : null;
    const url = request ? request.url : String(input);
    const method = init?.method ?? request?.method ?? 'GET';
    const headers = new Headers(init?.headers ?? request?.headers);
    const signal = init?.signal ?? request?.signal ?? null;

    if (signal?.aborted) throw abortError();

    const data =
      init?.body !== undefined && init.body !== null
        ? await readBody(init.body)
        : request
          ? await request.text()
          : undefined;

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
      const onAbort = () => reject(abortError());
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
