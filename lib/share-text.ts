/**
 * The text half of the share image, kept pure so it is testable without a
 * canvas: its size, its brand line and the word wrap.
 */

/** Portrait export size: 4:5, the spec's share card. */
export const DICTATION_GAME_SHARE_WIDTH = 1080;
export const DICTATION_GAME_SHARE_HEIGHT = 1350;

/** The local brand footer; no URL, no account. */
export const DICTATION_GAME_SHARE_BRAND = 'RiffEcho · Nghe chép';

export type DictationGameShareTextBlock = {
  lines: string[];
  /** True when at least one word fell past `maxLines` and `…` was added. */
  truncated: boolean;
};

const ELLIPSIS = '…';

function normalizeParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((paragraph) => paragraph.trim().replace(/\s+/g, ' '))
    .filter((paragraph) => paragraph.length > 0);
}

/**
 * Greedy word wrap for a canvas line box. Words longer than the whole width
 * are hard-broken by character, and when the text exceeds `maxLines` the last
 * line is trimmed until it plus `…` fits. The caller supplies the measuring
 * function so the helper stays pure and testable without a canvas.
 */
export function wrapShareText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: (text: string) => number,
): DictationGameShareTextBlock {
  const paragraphs = normalizeParagraphs(text);
  if (paragraphs.length === 0) {
    return { lines: [], truncated: false };
  }
  if (maxLines <= 0) {
    return { lines: [], truncated: true };
  }

  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ');
    for (let index = 0; index < words.length; index += 1) {
      const word = words[index]!;

      // An explicit line break always starts a new line; only later words in
      // the same paragraph may extend it.
      if (index === 0) {
        lines.push(word);
        if (measure(word) > maxWidth) {
          lines.pop();
          hardBreakWord(lines, word, maxWidth, measure);
        }
        continue;
      }

      const current = lines.at(-1) ?? '';
      const candidate = `${current} ${word}`;
      if (measure(candidate) <= maxWidth) {
        lines[lines.length - 1] = candidate;
        continue;
      }
      if (measure(word) <= maxWidth) {
        lines.push(word);
        continue;
      }

      // No line fits the word: hard-break it by characters, keeping at least
      // one character per line even if the box is absurdly narrow.
      hardBreakWord(lines, word, maxWidth, measure);
    }
  }

  if (lines.length <= maxLines) {
    return { lines, truncated: false };
  }

  const kept = lines.slice(0, maxLines);
  kept[kept.length - 1] = ellipsize(kept.at(-1) ?? '', maxWidth, measure);
  return { lines: kept, truncated: true };
}

function hardBreakWord(
  lines: string[],
  word: string,
  maxWidth: number,
  measure: (text: string) => number,
): void {
  let rest = word;
  while (rest.length > 0) {
    let take = rest.length;
    while (take > 0 && measure(rest.slice(0, take)) > maxWidth) {
      take -= 1;
    }
    if (take === 0) {
      take = 1;
    }
    lines.push(rest.slice(0, take));
    rest = rest.slice(take);
  }
}

function ellipsize(
  text: string,
  maxWidth: number,
  measure: (text: string) => number,
): string {
  if (measure(`${text}${ELLIPSIS}`) <= maxWidth) {
    return `${text}${ELLIPSIS}`;
  }
  let keep = text.length;
  while (
    keep > 0 &&
    measure(`${text.slice(0, keep).trimEnd()}${ELLIPSIS}`) > maxWidth
  ) {
    keep -= 1;
  }
  return `${text.slice(0, keep).trimEnd()}${ELLIPSIS}`;
}
