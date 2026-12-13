/**
 * Article address entry for Trình duyệt dịch (#218, mobile spec §6.10):
 * URL-only in this ticket — keyword search classification over the same
 * input arrives with the omnibox ticket (#219), which will reuse this
 * module's scheme/host rules for the address branch. A missing scheme
 * gets `https://`; only http/https may open; any other scheme is
 * refused at the input with its own copy so the learner sees why.
 */

export type ArticleUrlError = 'empty' | 'scheme' | 'invalid';

export type ArticleUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: ArticleUrlError };

export function articleUrlErrorCopy(error: ArticleUrlError): string {
  switch (error) {
    case 'empty':
      return 'Dán link bài báo hoặc gõ địa chỉ web.';
    case 'scheme':
      return 'Chỉ mở được link http hoặc https.';
    case 'invalid':
      return 'Địa chỉ web chưa đúng. Ví dụ: voanews.com/…';
  }
}

const SCHEME_WITH_SLASHES = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//;
const SCHEME_LIKE = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
/** `host:port[/path]` — the colon introduces a port, not a scheme. */
const HOST_WITH_PORT = /^[^/?#\s]+:\d+(?:[/?#]|$)/;

export function normalizeArticleUrl(rawInput: string): ArticleUrlResult {
  const input = rawInput.trim();
  if (input.length === 0) return { ok: false, error: 'empty' };
  if (/\s/.test(input)) return { ok: false, error: 'invalid' };

  let candidate = input;
  const slashScheme = SCHEME_WITH_SLASHES.exec(input);
  if (slashScheme !== null) {
    const scheme = slashScheme[1]?.toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return { ok: false, error: 'scheme' };
    }
  } else if (SCHEME_LIKE.test(input) && !HOST_WITH_PORT.test(input)) {
    // `javascript:…`, `data:…`, `mailto:…` — a scheme with no `//`.
    return { ok: false, error: 'scheme' };
  } else if (!/^https?:\/\//i.test(input)) {
    candidate = `https://${input}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'scheme' };
  }
  if (parsed.username.length > 0 || parsed.password.length > 0) {
    return { ok: false, error: 'invalid' };
  }
  const host = parsed.hostname;
  const isAddressHost =
    host.includes('.') || host === 'localhost' || host.startsWith('[');
  if (!isAddressHost) return { ok: false, error: 'invalid' };
  return { ok: true, url: parsed.href };
}
