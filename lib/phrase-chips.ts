/**
 * Long-riff helpers (P2-6): phrase chips split a riff longer than 10 s into
 * two or three word-boundary chunks with proportional times. Pure so both
 * apps share one rule.
 */
import type { Segment } from './messages';

export const PHRASE_CHIP_MIN_DURATION_MS = 10_000;
export const PHRASE_CHIP_LONG_DURATION_MS = 18_000;
export type PhraseChip = {
  text: string;
  startMs: number;
  endMs: number;
};

/** Two chunks past 10 s, three past 18 s; fewer than six words stays whole. */
export function phraseChips(
  segment: Pick<Segment, 'startMs' | 'endMs' | 'text'>,
): PhraseChip[] {
  const duration = segment.endMs - segment.startMs;
  if (duration < PHRASE_CHIP_MIN_DURATION_MS) return [];
  const words = segment.text.trim().split(/\s+/).filter(Boolean);
  if (words.length < 6) return [];
  const count = duration >= PHRASE_CHIP_LONG_DURATION_MS ? 3 : 2;
  const chunks: PhraseChip[] = [];
  let wordStart = 0;
  for (let index = 0; index < count; index += 1) {
    const wordEnd =
      index === count - 1
        ? words.length
        : Math.round(((index + 1) * words.length) / count);
    const text = words.slice(wordStart, wordEnd).join(' ');
    if (text.length > 0) {
      chunks.push({
        text,
        startMs: Math.round(
          segment.startMs + (duration * wordStart) / words.length,
        ),
        endMs: Math.round(
          segment.startMs + (duration * wordEnd) / words.length,
        ),
      });
    }
    wordStart = wordEnd;
  }
  return chunks.length > 1 ? chunks : [];
}

/**
 * Short static Vietnamese pronunciation hints for a riff (P2-6): final
 * consonant endings, -ed/-s endings, th and linking. No AI, no scoring.
 */
export function pronunciationTips(text: string): string[] {
  const cleaned = text.trim().toLowerCase();
  if (cleaned.length === 0) return [];
  const words = cleaned.match(/[a-z']+/g) ?? [];
  const last = words.at(-1) ?? '';
  const tips: string[] = [];
  const edVerb = words.find(
    (word) =>
      word.length > 4 &&
      /(ied|[^aeiou]ed)$/.test(word) &&
      !['need', 'feed', 'seed', 'shed', 'bled', 'fled'].includes(word),
  );
  const sEnding =
    last.length > 3 &&
    last.endsWith('s') &&
    !last.endsWith('ss') &&
    !['this', 'that', 'was', 'has', 'yes', 'does', 'his', 'hers', 'ours', 'theirs'].includes(last);
  if (edVerb !== undefined) {
    tips.push(
      'Đuôi -ed: /ɪd/ sau t/d (wanted), /t/ sau âm vô thanh (worked), /d/ sau âm hữu thanh (played).',
    );
  } else if (sEnding) {
    tips.push(
      'Đuôi -s/-es: /ɪz/ sau s/z/sh/ch/j (watches), /s/ sau âm vô thanh (works), /z/ sau âm hữu thanh (plays).',
    );
  }
  if (/\b\w*th\w*\b/.test(cleaned)) {
    tips.push(
      'Âm th: đặt lưỡi giữa hai hàm răng, thở nhẹ (think) hoặc rung nhẹ (this).',
    );
  }
  if (words.length >= 3) {
    tips.push(
      'Nối âm: đọc liền phụ âm cuối của từ trước với nguyên âm đầu của từ sau (an_apple, turn_it_on).',
    );
  }
  tips.push(
    'Nghe kỹ trọng âm và âm cuối của từ cuối câu; đọc lại chậm hơn một nhịp rồi tăng tốc.',
  );
  return tips.slice(0, 2);
}
