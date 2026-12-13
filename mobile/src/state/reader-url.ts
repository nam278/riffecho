/**
 * Article omnibox for Trình duyệt dịch (#218/#220, mobile spec §6.10):
 * one input classifies as an address (opened as-is through the
 * article WebView, missing scheme gets `https://`, only http/https —
 * any other scheme is refused at the input with its own copy) or as a
 * keyword search (opened as a Google results page in that same
 * WebView; no search API is called anywhere).
 */

export type ArticleUrlError = 'empty' | 'scheme' | 'invalid';

export type ArticleUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: ArticleUrlError };

export function articleUrlErrorCopy(error: ArticleUrlError): string {
  switch (error) {
    case 'empty':
      return 'Dán link bài báo, gõ địa chỉ web hoặc từ khoá để tìm kiếm.';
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

export type OmniboxResult =
  | { ok: true; kind: 'address' | 'search'; url: string }
  | { ok: false; error: ArticleUrlError };

const GOOGLE_SEARCH_BASE = 'https://www.google.com/search';

function googleSearchResult(query: string): OmniboxResult {
  return {
    ok: true,
    kind: 'search',
    url: `${GOOGLE_SEARCH_BASE}?q=${encodeURIComponent(query)}`,
  };
}

/**
 * Classify omnibox input (#220): an explicit scheme or a
 * domain/path-shaped token is an address (delegated to
 * `normalizeArticleUrl`, so a non-http(s) scheme or a malformed
 * intended address stays an input error); anything else — a bare
 * word or text with spaces — is a keyword search opened on Google in
 * the article WebView.
 */
export function resolveOmniboxInput(rawInput: string): OmniboxResult {
  const input = rawInput.trim();
  if (input.length === 0) return { ok: false, error: 'empty' };

  if (SCHEME_WITH_SLASHES.test(input)) {
    const result = normalizeArticleUrl(input);
    return result.ok
      ? { ok: true, kind: 'address', url: result.url }
      : result;
  }
  if (/\s/.test(input)) return googleSearchResult(input);
  if (SCHEME_LIKE.test(input) && !HOST_WITH_PORT.test(input)) {
    return { ok: false, error: 'scheme' };
  }

  const result = normalizeArticleUrl(input);
  if (result.ok) return { ok: true, kind: 'address', url: result.url };
  // Not address-shaped (single word, host without a dot, …): keyword.
  return googleSearchResult(input);
}

/**
 * Whether a loaded page is a Google search-results page (#220),
 * decided per load from its URL: a `google.*` host (including
 * regional `google.co.uk`-shaped domains, but never a lookalike such
 * as `google.com.evil.com`) serving `/search`.
 */
export function isGoogleSearchPageUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const labels = parsed.hostname.toLowerCase().split('.').filter(Boolean);
  const googleIndex = labels.indexOf('google');
  if (googleIndex < 0) return false;
  const tldLabels = labels.slice(googleIndex + 1);
  if (tldLabels.length < 1 || tldLabels.length > 2) return false;
  if (tldLabels.some((label) => !/^[a-z]{2,}$/.test(label))) return false;
  return parsed.pathname === '/search' || parsed.pathname === '/search/';
}
