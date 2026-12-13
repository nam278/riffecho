/**
 * Reader-mode fallback extraction (#218, mobile spec §6.10): the
 * demoted surface behind the original page. When the native load
 * fails or the injected paragraph probe finds ~nothing (blocked /
 * paywall shell), the article HTML is fetched again through the
 * native HTTP path (no CORS in the bridge WebView) and reduced to
 * title + substantive paragraphs + images. Both surfaces failing
 * returns null and the host shows the system-browser last resort.
 * Links become plain text here by design (spec §10.4 fallback).
 */

export type ReaderImage = { src: string; alt: string };

export type ReaderArticle = {
  title: string;
  paragraphs: string[];
  images: ReaderImage[];
};

/** Shorter stubs (nav labels, subscribe nags) are not article body. */
const MIN_PARAGRAPH_CHARS = 20;
const MAX_IMAGES = 10;

function normalizeText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function isHidden(el: Element): boolean {
  if ((el as HTMLElement).hidden) return true;
  const style = el.getAttribute('style') ?? '';
  return /display\s*:\s*none/i.test(style);
}

function substantiveParagraphs(scope: Element): string[] {
  const paragraphs: string[] = [];
  for (const node of scope.querySelectorAll('p')) {
    if (node.closest('nav, header, footer, aside, form')) continue;
    if (isHidden(node)) continue;
    const text = normalizeText(node.textContent ?? '');
    if (text.length < MIN_PARAGRAPH_CHARS) continue;
    paragraphs.push(text.slice(0, 4000));
  }
  return paragraphs;
}

function extractImages(scope: Element, baseUrl: string): ReaderImage[] {
  const images: ReaderImage[] = [];
  const seen = new Set<string>();
  for (const img of scope.querySelectorAll('img')) {
    const rawSrc = img.getAttribute('src') ?? '';
    if (rawSrc.length === 0 || rawSrc.startsWith('data:')) continue;
    if (img.getAttribute('width') === '1' && img.getAttribute('height') === '1') {
      continue;
    }
    let src = rawSrc;
    try {
      src = new URL(rawSrc, baseUrl).href;
    } catch {
      // Unresolvable src against a malformed base: keep it only when
      // it is already absolute http(s).
      if (!/^https?:\/\//i.test(rawSrc)) continue;
    }
    if (seen.has(src)) continue;
    seen.add(src);
    images.push({
      src,
      alt: normalizeText(img.getAttribute('alt') ?? '').slice(0, 200),
    });
    if (images.length >= MAX_IMAGES) break;
  }
  return images;
}

/**
 * Parse article HTML into the reader model, or null when there is no
 * substantive body to show (paywall shell, bot wall, empty page).
 * Runs on the bridge WebView's DOMParser — pure over its inputs.
 */
export function extractReaderArticle(
  html: string,
  baseUrl: string,
): ReaderArticle | null {
  if (typeof DOMParser === 'undefined') return null;
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(html, 'text/html');
  } catch {
    return null;
  }
  const articleEl = doc.querySelector('article');
  const scoped = articleEl ?? doc.body;
  if (scoped === null) return null;

  let paragraphs = substantiveParagraphs(scoped);
  if (paragraphs.length === 0 && articleEl !== null && doc.body !== null) {
    paragraphs = substantiveParagraphs(doc.body);
  }
  if (paragraphs.length === 0) return null;

  const heading =
    (articleEl?.querySelector('h1') ?? doc.querySelector('h1'))?.textContent ??
    '';
  const title = normalizeText(heading).slice(0, 300) ||
    normalizeText(doc.title).slice(0, 300);

  const imageScope =
    paragraphs.length > 0 && articleEl !== null ? articleEl : (doc.body ?? scoped);
  return {
    title,
    paragraphs,
    images: extractImages(imageScope, baseUrl),
  };
}

/**
 * Fetch + extract behind the injected fetch seam (native HTTP in the
 * app). Any failure — transport, non-2xx, or no substantive body —
 * is null: the caller decides the both-surfaces-failed state.
 */
export async function loadReaderArticle(input: {
  url: string;
  fetchImpl: typeof fetch;
}): Promise<ReaderArticle | null> {
  let html: string;
  try {
    const response = await input.fetchImpl(input.url, {
      headers: { Accept: 'text/html' },
    });
    if (!response.ok) return null;
    html = await response.text();
  } catch {
    return null;
  }
  return extractReaderArticle(html, input.url);
}
