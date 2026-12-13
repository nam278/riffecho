/**
 * Fixed source presets for Trình duyệt dịch (#219, mobile spec §6.10):
 * pure data only — label, a short text mark (no fetched publisher
 * logos) and the https homepage/section URL. Tapping a preset opens
 * the URL directly in the article WebView (#218 flow); there is no
 * RSS list step. Destinations are locked by
 * `mobile/tests/reader-presets.test.ts` and recorded in §6.10.
 */

export interface ReaderPreset {
  id: string;
  label: string;
  mark: string;
  url: string;
}

export const READER_PRESETS: readonly ReaderPreset[] = [
  {
    id: 'voa-learning-english',
    label: 'VOA Learning English',
    mark: 'VOA',
    url: 'https://learningenglish.voanews.com/',
  },
  {
    id: 'bbc-learning-english',
    label: 'BBC Learning English',
    mark: 'BBC',
    url: 'https://www.bbc.co.uk/learningenglish',
  },
  {
    id: 'guardian',
    label: 'Guardian',
    mark: 'G',
    url: 'https://www.theguardian.com/',
  },
  {
    id: 'tuoi-tre-news',
    label: 'Tuổi Trẻ News',
    mark: 'TT',
    url: 'https://tuoitrenews.vn/',
  },
  {
    id: 'vietnam-news',
    label: 'Vietnam News',
    mark: 'VN',
    url: 'https://vietnamnews.vn/',
  },
  {
    id: 'vnexpress-international',
    label: 'VnExpress International',
    mark: 'VnE',
    url: 'https://e.vnexpress.net/',
  },
];
