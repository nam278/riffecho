/**
 * Home smart input (mobile spec §6.2): one box for a YouTube link or
 * search words. A parseable YouTube video link opens the Player;
 * anything else address-shaped is refused at the input and is NEVER
 * sent as a search query (a pasted URL may carry tokens); everything
 * else — a single bare word included — searches YouTube.
 */
import { parseYouTubeUrl } from '@riff/lib/youtube';

export type HomeInput =
  | { kind: 'empty' }
  | { kind: 'video'; url: string }
  | { kind: 'invalid-link' }
  | { kind: 'search'; query: string };

/** `javascript:…`, `mailto:…`; a space-free token only. */
const SCHEME_LIKE = /^[a-z][a-z0-9+.-]*:/i;

/** Dotted name ending in a letter TLD, an IPv4, or a local dev host. */
const ADDRESS_HOST =
  /^(?:(?:[^.\s]+\.)+(?:\p{L}{2,}|xn--[a-z0-9-]+)|(?:\d{1,3}\.){3}\d{1,3}|localhost|\[[0-9a-f:.]+\])$/iu;

function hostOf(token: string): string {
  const authority = token.replace(/^\/\//, '').split(/[/?#]/)[0] ?? '';
  return authority
    .slice(authority.lastIndexOf('@') + 1)
    .replace(/:\d*$/, '')
    .replace(/\.$/, '');
}

export function classifyHomeInput(rawInput: string): HomeInput {
  const input = rawInput.trim();
  if (input === '') return { kind: 'empty' };
  if (parseYouTubeUrl(input) !== null) return { kind: 'video', url: input };
  // Also catches "title https://…" share text.
  if (input.includes('://')) return { kind: 'invalid-link' };
  if (/\s/.test(input)) return { kind: 'search', query: input };

  // A video link pasted without its scheme (`youtu.be/…`).
  const withScheme = `https://${input}`;
  if (parseYouTubeUrl(withScheme) !== null) {
    return { kind: 'video', url: withScheme };
  }
  if (SCHEME_LIKE.test(input) || ADDRESS_HOST.test(hostOf(input))) {
    return { kind: 'invalid-link' };
  }
  return { kind: 'search', query: input };
}
