/**
 * Home smart input (mobile spec §6.2): one box for a YouTube link, search
 * words or a `/btw` question. `/btw` goes to the quick chat and is never
 * searched. A YouTube video link opens the Player, also when it is the
 * only one inside a longer text. Anything else carrying an address is
 * refused at the input and is NEVER sent as a search query (a pasted URL
 * may carry tokens): a `://` link, a dotted host with a `/path` or
 * `?query`, or a single token that is an address or a known-scheme URI.
 * Everything else — a bare word, `Re:Zero`, a sentence that only names a
 * domain — searches YouTube.
 */
import { parseYouTubeUrl } from '@riff/lib/youtube';

import { parseBtwCommand } from '@/state/btw';

export type HomeInput =
  | { kind: 'empty' }
  | { kind: 'btw'; question: string }
  | { kind: 'video'; url: string }
  | { kind: 'invalid-link' }
  | { kind: 'search'; query: string };

const KNOWN_SCHEME =
  /^(?:https?|ftps?|wss?|file|javascript|data|blob|about|mailto|tel|sms|intent|content|chrome|capacitor):./i;

/** Dotted name ending in a letter TLD, an IPv4, or a local dev host. */
const ADDRESS_HOST =
  /^(?:(?:[^.\s]+\.)+(?:\p{L}{2,}|xn--[a-z0-9-]+)|(?:\d{1,3}\.){3}\d{1,3}|localhost|\[[0-9a-f:.]+\])$/iu;

/** Quotes, brackets and sentence punctuation around a pasted link. */
const WRAPPING = /^[([{<"'“‘]+|[)\]}>"'”’.,;:!?]+$/g;

/** Host and what follows it (`/path`, `?query`, `#…`) of one token. */
function splitAddress(token: string): { host: string; rest: string } {
  const address = token.replace(/^\/\//, '');
  const end = address.search(/[/?#]/);
  const authority = end === -1 ? address : address.slice(0, end);
  return {
    host: authority
      .slice(authority.lastIndexOf('@') + 1)
      .replace(/:\d*$/, '')
      .replace(/\.$/, ''),
    rest: end === -1 ? '' : address.slice(end),
  };
}

/** A link with something to leak: a scheme, or a host plus path/query. */
function isLink(token: string): boolean {
  if (token.includes('://')) return true;
  const { host, rest } = splitAddress(token);
  return ADDRESS_HOST.test(host) && /^[/?]/.test(rest);
}

/** The token as a YouTube video URL, adding a missing scheme. */
function videoUrl(token: string): string | null {
  const url = token.includes('://') ? token : `https://${token}`;
  return parseYouTubeUrl(url) !== null ? url : null;
}

export function classifyHomeInput(rawInput: string): HomeInput {
  const input = rawInput.trim();
  if (input === '') return { kind: 'empty' };
  const btw = parseBtwCommand(input);
  if (btw !== null) return { kind: 'btw', question: btw.question };
  if (parseYouTubeUrl(input) !== null) return { kind: 'video', url: input };

  const tokens = input
    .split(/\s+/)
    .map((token) => token.replace(WRAPPING, ''));
  const single = tokens.length === 1;
  const links = tokens.filter(isLink);
  const videos = links.flatMap((token) => videoUrl(token) ?? []);
  if (videos.length === 1) return { kind: 'video', url: videos[0] as string };
  if (links.length > 0) return { kind: 'invalid-link' };
  // A lone address or URI without a path (`vnexpress.net`, `mailto:…`).
  if (
    single &&
    (KNOWN_SCHEME.test(input) || ADDRESS_HOST.test(splitAddress(input).host))
  ) {
    return { kind: 'invalid-link' };
  }
  return { kind: 'search', query: input };
}
