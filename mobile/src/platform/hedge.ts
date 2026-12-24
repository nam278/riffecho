/**
 * A YouTube reply sometimes stalls half-way while the same request sent again
 * completes at once (seen 2026-12-24). So a request that has no complete
 * reply after `HEDGE_AFTER_MS`, or that the network drops, goes out once
 * more: the first complete reply wins and the other is aborted. Never more
 * than two. The caller's signal ends both, so its time limit still covers the
 * whole.
 */
import { EMPTY_BODY_STATUSES } from './http';

export const HEDGE_AFTER_MS = 3_500;

/**
 * Run `attempt` hedged. It resolves with any complete reply, an HTTP error
 * included (so that is not retried), and rejects when the network failed.
 */
export function hedged<T>(
  attempt: (signal: AbortSignal) => Promise<T>,
  signal?: AbortSignal | null,
): Promise<T> {
  const aborted = () =>
    signal?.reason ?? new DOMException('Aborted', 'AbortError');
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(aborted());
      return;
    }
    const sent: AbortController[] = [];
    let failed = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (winner?: AbortController) => {
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      for (const other of sent) if (other !== winner) other.abort();
    };
    function cancel(): void {
      settle();
      reject(aborted());
    }
    const send = () => {
      clearTimeout(timer);
      const controller = new AbortController();
      sent.push(controller);
      attempt(controller.signal).then(
        (reply) => {
          if (settled) return;
          settle(controller);
          resolve(reply);
        },
        (error: unknown) => {
          if (settled) return;
          failed += 1;
          if (sent.length < 2) {
            send();
          } else if (failed === sent.length) {
            settle();
            reject(error);
          }
        },
      );
    };

    signal?.addEventListener('abort', cancel, { once: true });
    send();
    timer = setTimeout(send, HEDGE_AFTER_MS);
  });
}

/** One signal that aborts with whichever of the two does first. */
function either(
  first: AbortSignal | null | undefined,
  second: AbortSignal | undefined,
): AbortSignal | undefined {
  if (!first || !second) return first ?? second;
  const both = new AbortController();
  for (const signal of [first, second]) {
    if (signal.aborted) both.abort(signal.reason);
    signal.addEventListener('abort', () => both.abort(signal.reason), {
      once: true,
    });
  }
  return both.signal;
}

/**
 * `fetchImpl` hedged; the reply resolves only once its body is complete.
 * `leave` ends every request, beside the signal each one brings.
 */
export function hedgedFetch(
  fetchImpl: typeof fetch,
  leave?: AbortSignal,
): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) =>
    hedged(async (signal) => {
      const response = await fetchImpl(input, { ...init, signal });
      const body = await response.arrayBuffer();
      return new Response(
        EMPTY_BODY_STATUSES.has(response.status) ? null : body,
        { status: response.status, headers: response.headers },
      );
    }, either(init?.signal, leave))) as typeof fetch;
}
