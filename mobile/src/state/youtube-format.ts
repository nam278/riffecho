/**
 * Channel, playlist and card meta in Vietnamese. The InnerTube requests ask for English
 * (`hl: 'en'`) because the reply parsers go by what a text says, so the app
 * translates the few shapes it shows. An unknown text stays as it came.
 */

/** `23.1M`, `319,708` → `23,1 Tr`, `319.708` (nghìn, triệu, tỷ: N, Tr, T). */
function viCount(amount: string, unit: string | undefined): string {
  const swapped = amount.replace(/[.,]/g, (mark) => (mark === '.' ? ',' : '.'));
  const word = { K: ' N', M: ' Tr', B: ' T' }[unit ?? ''] ?? '';
  return `${swapped}${word}`;
}

const COUNTED = /^([\d.,]+)([KMB])? (\w+)$/;

export function viSubscribers(text: string): string {
  const [, amount, unit, noun] = COUNTED.exec(text) ?? [];
  return amount !== undefined && /^subscribers?$/.test(noun ?? '')
    ? `${viCount(amount, unit)} người đăng ký`
    : text;
}

export function viViews(text: string): string {
  if (text === 'No views') return 'Chưa có lượt xem';
  const [, amount, unit, noun] = COUNTED.exec(text) ?? [];
  if (amount === undefined) return text;
  if (/^views?$/.test(noun ?? '')) return `${viCount(amount, unit)} lượt xem`;
  return noun === 'watching'
    ? `${viCount(amount, unit)} người đang xem`
    : text;
}

/** A row's `12:34` or `1:02:03` badge in ms; 0 when there is none. */
export function clockMs(text: string | undefined): number {
  return /^\d+(:\d{2})+$/.test(text ?? '')
    ? (text ?? '')
        .split(':')
        .reduce((total, part) => total * 60 + Number(part), 0) * 1000
    : 0;
}

/** `33 videos`, `107 episodes`, `51 lessons` → `33 video`. */
export function viVideoCount(text: string): string {
  const [, amount, unit, noun] = COUNTED.exec(text) ?? [];
  return amount !== undefined && /^(videos?|episodes?|lessons?)$/.test(noun ?? '')
    ? `${viCount(amount, unit)} video`
    : text;
}

/** `33 videos` as a number; null for a rounded one (`1.2K`) or none. */
export function videoCount(text: string): number | null {
  const [, amount, unit] = COUNTED.exec(text) ?? [];
  if (amount === undefined || unit) return null;
  return Number(amount.replace(/[.,]/g, '')) || null;
}

/** `Video 5/33`, without the count when it is unknown; '' without a place. */
export function listPlace(position: number | null, count: number | null): string {
  if (position === null) return '';
  // A count below the place is not the count of this list.
  return count !== null && position <= count
    ? `Video ${position}/${count}`
    : `Video ${position}`;
}

const UNITS: Record<string, string> = {
  second: 'giây',
  minute: 'phút',
  hour: 'giờ',
  day: 'ngày',
  week: 'tuần',
  month: 'tháng',
  year: 'năm',
};
const PREFIXES: Record<string, string> = {
  Streamed: 'Phát trực tiếp ',
  Premiered: 'Công chiếu ',
};
const AGO =
  /^(?:(Streamed|Premiered) )?(\d+) (second|minute|hour|day|week|month|year)s? ago$/;

export function viPublished(text: string): string {
  const [, prefix, amount, unit] = AGO.exec(text) ?? [];
  return amount === undefined
    ? text
    : `${PREFIXES[prefix ?? ''] ?? ''}${amount} ${UNITS[unit ?? '']} trước`;
}
