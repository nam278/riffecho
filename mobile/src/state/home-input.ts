/**
 * Home smart input (mobile spec §6.2): one box for a YouTube link, search
 * words or a `/btw` question. `/btw` goes to the quick chat and is never
 * searched. A YouTube video link opens the Player, also when it is the
 * only video linked inside a longer text; a channel link (`/@handle`,
 * `/channel/UC…`) opens that channel the same way, unless the text also
 * links a video. Anything else carrying an address
 * is refused at the input and is NEVER sent as a search query (a pasted URL
 * may carry tokens): a `://` or `https:/` link, a dotted host with a
 * `/path`, `?query` or `#fragment`, or a single token that is an address
 * with a common ending or a known-scheme URI. Everything else — a bare
 * word, `Re:Zero`, `node.js`, a sentence that only names a domain —
 * searches YouTube.
 */
import { parseYouTubeUrl } from '@riff/lib/youtube';

import { parseBtwCommand } from '@/state/btw';
import { isChannelId } from '@/state/innertube';

export type ChannelLink = { channelId: string } | { handle: string };

export type HomeInput =
  | { kind: 'empty' }
  | { kind: 'btw'; question: string }
  | { kind: 'video'; url: string }
  | { kind: 'channel'; link: ChannelLink }
  | { kind: 'invalid-link' }
  | { kind: 'search'; query: string };

const KNOWN_SCHEME =
  /^(?:https?|ftps?|wss?|file|javascript|data|blob|about|mailto|tel|sms|intent|content|chrome|capacitor):./i;

/** Dotted name ending in a letter TLD, an IPv4, or a local dev host. */
const ADDRESS_HOST =
  /^(?:(?:[^.\s]+\.)+(?:\p{L}{2,}|xn--[a-z0-9-]+)|(?:\d{1,3}\.){3}\d{1,3}|localhost|\[[0-9a-f:.]+\])$/iu;

/**
 * Endings that make a lone dotted word an address. `node.js` and `will.i.am`
 * are things to search for.
 */
const COMMON_ENDINGS = new Set(
  (
    'com net org edu gov mil int info biz io co ai app dev me tv cc xyz ' +
    'online site tech store shop blog news page link live club pro cloud ' +
    'wiki vn uk us de fr jp kr cn tw hk sg th id my ph in au nz ca br mx ' +
    'ar es it pt nl be ch at se no dk fi pl cz ru ua tr za eu gg ly to so fm ' +
    'internal local lan'
  ).split(' '),
);

/** An address by itself, without a path: an IP, a dev host, a common ending. */
function isBareAddress(host: string): boolean {
  if (!ADDRESS_HOST.test(host)) return false;
  const ending = host.slice(host.lastIndexOf('.') + 1).toLowerCase();
  return (
    !/\p{L}/u.test(ending) ||
    /^(?:localhost$|www\.)/i.test(host) ||
    host.startsWith('[') ||
    ending.startsWith('xn--') ||
    COMMON_ENDINGS.has(ending)
  );
}

/** `https:/host` is a mistyped link, which URL parsing also accepts. */
const WEB_SCHEME = /^https?:\//i;

/** Quotes, brackets and sentence punctuation around a pasted link. */
const WRAPPING = /^[([{<"'“‘]+|[)\]}>"'”’.,;:!?]+$/g;
/** The same, leaving square brackets, which also spell an IPv6 host. */
const OUTER_WRAPPING = /^[({<"'“‘]+|[)}>"'”’.,;:!?]+$/g;
const IPV6_START = /^\[[0-9a-f]*:[0-9a-f:.]*\]/i;

function unwrap(token: string): string {
  const inner = token.replace(OUTER_WRAPPING, '');
  return IPV6_START.test(inner) ? inner : inner.replace(WRAPPING, '');
}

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

/** A link with something to leak: a scheme, or a host and what follows it. */
function isLink(token: string): boolean {
  if (token.includes('://') || WEB_SCHEME.test(token)) return true;
  const { host, rest } = splitAddress(token);
  return ADDRESS_HOST.test(host) && rest !== '';
}

function withScheme(token: string): string {
  return token.includes('://') || WEB_SCHEME.test(token)
    ? token
    : `https://${token}`;
}

/** The token as a YouTube video URL, adding a missing scheme. */
function videoUrl(token: string): string | null {
  const url = withScheme(token);
  return parseYouTubeUrl(url) !== null ? url : null;
}

const CHANNEL_HOST = /^(?:(?:www|m|music)\.)?youtube\.com$/;
const CHANNEL_PATH =
  /^\/(?:(@[^/]+)|channel\/([^/]+))(?:\/(?:videos|featured|about|streams|shorts|playlists|community|posts))?\/?$/;

/**
 * The channel a token links to. Only the handle or id is kept, so nothing
 * else of a pasted link is ever sent.
 */
function channelLink(token: string): ChannelLink | null {
  let url: URL;
  try {
    url = new URL(withScheme(token));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !CHANNEL_HOST.test(url.hostname)) {
    return null;
  }
  const [, handle, channelId] = CHANNEL_PATH.exec(url.pathname) ?? [];
  if (handle !== undefined) return { handle };
  return isChannelId(channelId) ? { channelId } : null;
}

export function classifyHomeInput(rawInput: string): HomeInput {
  const input = rawInput.trim();
  if (input === '') return { kind: 'empty' };
  const btw = parseBtwCommand(input);
  if (btw !== null) return { kind: 'btw', question: btw.question };
  // With a space in it the whole box is not one URL, whatever URL parsing
  // makes of it.
  if (!/\s/.test(input) && parseYouTubeUrl(input) !== null) {
    return { kind: 'video', url: input };
  }

  const tokens = input.split(/\s+/).map(unwrap);
  const links = tokens.filter(isLink);
  // By video id, so the same link pasted twice still opens.
  const videos = new Map(
    links.flatMap((token) => {
      const url = videoUrl(token);
      return url === null
        ? []
        : [[parseYouTubeUrl(url)?.videoId ?? url, url] as const];
    }),
  );
  if (videos.size === 1) {
    return { kind: 'video', url: [...videos.values()][0] as string };
  }
  // One channel, however many times it is linked.
  const channels = new Map<string, ChannelLink>();
  for (const token of links) {
    const link = channelLink(token);
    if (link === null) continue;
    const key = 'handle' in link ? link.handle.toLowerCase() : link.channelId;
    if (!channels.has(key)) channels.set(key, link);
  }
  if (videos.size === 0 && channels.size === 1) {
    return { kind: 'channel', link: [...channels.values()][0] as ChannelLink };
  }
  if (links.length > 0) return { kind: 'invalid-link' };
  // A lone address or URI without a path (`vnexpress.net`, `mailto:…`).
  const [lone = ''] = tokens;
  if (
    tokens.length === 1 &&
    (KNOWN_SCHEME.test(lone) || isBareAddress(splitAddress(lone).host))
  ) {
    return { kind: 'invalid-link' };
  }
  return { kind: 'search', query: input };
}
