/**
 * Online subtitle providers for external subtitles (v1.50, #285).
 *
 * Pure, Chrome-free adapters: provider ids/labels, language filter mapping
 * (SubDL upper ISO 639-1, OpenSubtitles/MySubs lower ISO 639-1, OpenSubtitles
 * v3 ISO 639-2), URL builders, response parsers for the four providers, host
 * allow-listing, normalized result/status shapes, short Vietnamese error copy
 * and the background message contracts. The background owns all network
 * requests and the learner's keys; the content script only sends the query and
 * the chosen result back.
 */

import type { ExternalSubtitleTrack } from './external-subtitle';

export const EXTERNAL_SUBTITLE_PROVIDERS = [
  'subdl',
  'opensubtitles',
  'mysubs',
  'opensubtitles-v3',
] as const;
export type ExternalSubtitleProviderId =
  (typeof EXTERNAL_SUBTITLE_PROVIDERS)[number];

export const EXTERNAL_SUBTITLE_KEY_PROVIDERS = [
  'subdl',
  'opensubtitles',
] as const;
export type ExternalSubtitleKeyProvider =
  (typeof EXTERNAL_SUBTITLE_KEY_PROVIDERS)[number];

export const EXTERNAL_SUBTITLE_PROVIDER_LABELS: Record<
  ExternalSubtitleProviderId,
  string
> = {
  subdl: 'SubDL',
  opensubtitles: 'OpenSubtitles',
  mysubs: 'MySubs',
  'opensubtitles-v3': 'OpenSubtitles v3',
};

/** Compact tab labels that fit four tabs inside the popover width. */
export const EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS: Record<
  ExternalSubtitleProviderId,
  string
> = {
  subdl: 'SubDL',
  opensubtitles: 'OpenSub',
  mysubs: 'MySubs',
  'opensubtitles-v3': 'OS v3',
};

export const EXTERNAL_SUBTITLE_MAX_QUERY_LENGTH = 200;
export const EXTERNAL_SUBTITLE_MAX_RESULTS_PER_PROVIDER = 30;
export const EXTERNAL_SUBTITLE_DEFAULT_LANGUAGE_FILTER = 'en-vi';

export type ExternalSubtitleLanguageOption = {
  code: string;
  label: string;
};

/** Common UI language choices; the provider code mapping lives below. */
export const EXTERNAL_SUBTITLE_LANGUAGES: readonly ExternalSubtitleLanguageOption[] =
  [
    { code: 'en', label: 'Tiếng Anh' },
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'es', label: 'Tiếng Tây Ban Nha' },
    { code: 'fr', label: 'Tiếng Pháp' },
    { code: 'de', label: 'Tiếng Đức' },
    { code: 'pt', label: 'Tiếng Bồ Đào Nha' },
    { code: 'it', label: 'Tiếng Ý' },
    { code: 'ru', label: 'Tiếng Nga' },
    { code: 'ja', label: 'Tiếng Nhật' },
    { code: 'ko', label: 'Tiếng Hàn' },
    { code: 'zh', label: 'Tiếng Trung' },
    { code: 'th', label: 'Tiếng Thái' },
    { code: 'id', label: 'Tiếng Indonesia' },
    { code: 'ar', label: 'Tiếng Ả Rập' },
    { code: 'hi', label: 'Tiếng Hindi' },
  ];

export const EXTERNAL_SUBTITLE_FILTER_OPTIONS: readonly {
  value: string;
  label: string;
}[] = [
  { value: 'en-vi', label: 'EN + VI' },
  { value: 'all', label: 'Tất cả' },
  ...EXTERNAL_SUBTITLE_LANGUAGES.map((language) => ({
    value: language.code,
    label: language.label,
  })),
];

/** ISO 639-1 → ISO 639-2/T for the Stremio OpenSubtitles v3 addon. */
const ISO_639_2: Record<string, string> = {
  en: 'eng',
  vi: 'vie',
  es: 'spa',
  fr: 'fra',
  de: 'deu',
  pt: 'por',
  it: 'ita',
  ru: 'rus',
  ja: 'jpn',
  ko: 'kor',
  zh: 'zho',
  th: 'tha',
  id: 'ind',
  ar: 'ara',
  hi: 'hin',
  nl: 'nld',
  sv: 'swe',
  no: 'nor',
  da: 'dan',
  fi: 'fin',
  pl: 'pol',
  tr: 'tur',
  uk: 'ukr',
  ro: 'ron',
  el: 'ell',
  cs: 'ces',
  hu: 'hun',
  he: 'heb',
  ms: 'msa',
  tl: 'tgl',
};

const ISO_639_2_INVERSE: Record<string, string> = Object.fromEntries(
  Object.entries(ISO_639_2).map(([short, long]) => [long, short]),
);

const KNOWN_UI_CODES = new Set(
  EXTERNAL_SUBTITLE_LANGUAGES.map((language) => language.code),
);

export function isExternalSubtitleLanguageFilter(
  value: unknown,
): value is string {
  return (
    typeof value === 'string' &&
    (value === 'en-vi' || value === 'all' || KNOWN_UI_CODES.has(value))
  );
}

export function normalizeExternalSubtitleLanguageFilter(
  value: unknown,
): string {
  return isExternalSubtitleLanguageFilter(value)
    ? value
    : EXTERNAL_SUBTITLE_DEFAULT_LANGUAGE_FILTER;
}

/** UI language codes covered by a filter; `null` means no filter (all). */
export function externalSubtitleFilterUiCodes(
  filter: string,
): string[] | null {
  const normalized = normalizeExternalSubtitleLanguageFilter(filter);
  if (normalized === 'all') {
    return null;
  }
  if (normalized === 'en-vi') {
    return ['en', 'vi'];
  }
  return [normalized];
}

export function externalSubtitleLanguageLabel(code: string): string {
  const normalized = code.trim().toLowerCase();
  return (
    EXTERNAL_SUBTITLE_LANGUAGES.find(
      (language) => language.code === normalized,
    )?.label ??
    (normalized.length > 0 ? normalized.toUpperCase() : '?')
  );
}

/** Map one UI language code to the provider's own code. */
export function externalSubtitleLanguageCodeFor(
  provider: ExternalSubtitleProviderId,
  uiCode: string,
): string {
  const code = uiCode.trim().toLowerCase();
  switch (provider) {
    case 'subdl':
      return code.toUpperCase();
    case 'opensubtitles':
    case 'mysubs':
      return code;
    case 'opensubtitles-v3':
      return ISO_639_2[code] ?? code;
  }
}

/**
 * Provider codes for a language filter; `null` means the learner chose All and
 * the provider request omits its language parameter.
 */
export function externalSubtitleLanguageCodesFor(
  provider: ExternalSubtitleProviderId,
  filter: string,
): string[] | null {
  const uiCodes = externalSubtitleFilterUiCodes(filter);
  if (uiCodes === null) {
    return null;
  }
  return uiCodes.map((code) => externalSubtitleLanguageCodeFor(provider, code));
}

/** Normalize a provider language code back to a UI (2-letter) code. */
export function externalSubtitleNormalizeLanguage(
  provider: ExternalSubtitleProviderId,
  raw: string,
): string | null {
  const value = raw.trim().toLowerCase();
  if (value.length === 0) {
    return null;
  }
  if (provider === 'opensubtitles-v3') {
    const mapped = ISO_639_2_INVERSE[value];
    if (mapped !== undefined) {
      return mapped;
    }
    const short = value.slice(0, 2);
    return KNOWN_UI_CODES.has(short) ? short : value;
  }
  const short = value.split(/[-_]/)[0] ?? value;
  return short.length > 0 ? short : null;
}

// ---------------------------------------------------------------------------
// Storage key names and declared hosts
// ---------------------------------------------------------------------------

/** Local, unsynced storage key for one provider key (`subdl:key`, ...). */
export function externalSubtitleKey(
  provider: ExternalSubtitleKeyProvider,
): string {
  return `${provider}:key`;
}

export function isExternalSubtitleKeyStorageKey(key: string): boolean {
  return (
    key === externalSubtitleKey('subdl') ||
    key === externalSubtitleKey('opensubtitles')
  );
}

const SUBDL_DOWNLOAD_BASE = 'https://dl.subdl.com';

/**
 * Only these HTTPS hosts may be requested for provider downloads. `*.strem.io`
 * covers the OpenSubtitles v3 addon, Cinemeta and the subtitle download
 * shards (`subsN.strem.io`) returned by the addon.
 */
export function isDeclaredExternalSubtitleHost(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'api.subdl.com' || host === 'dl.subdl.com') {
    return true;
  }
  if (host === 'mysubs.org') {
    return true;
  }
  if (host === 'opensubtitles.com' || host.endsWith('.opensubtitles.com')) {
    return true;
  }
  if (host === 'strem.io' || host.endsWith('.strem.io')) {
    return true;
  }
  return false;
}

/**
 * Resolve a provider URL (possibly relative for SubDL) and enforce HTTPS plus
 * the declared host list. MySubs' API returns `http://mysubs.org/...`; those
 * links upgrade to HTTPS and still validate.
 */
export function normalizeExternalSubtitleProviderUrl(
  raw: string,
  base?: string,
): string | null {
  const value = raw.trim();
  if (value.length === 0) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = base === undefined ? new URL(value) : new URL(value, base);
  } catch {
    return null;
  }
  if (parsed.protocol === 'http:' && parsed.hostname.toLowerCase() === 'mysubs.org') {
    parsed.protocol = 'https:';
  }
  if (!isDeclaredExternalSubtitleHost(parsed.href)) {
    return null;
  }
  return parsed.href;
}

// ---------------------------------------------------------------------------
// URL builders
// ---------------------------------------------------------------------------

export function buildSubdlSearchUrl(input: {
  query: string;
  filter: string;
  apiKey: string;
}): string {
  const url = new URL('https://api.subdl.com/api/v1/subtitles');
  url.searchParams.set('film_name', input.query.trim());
  url.searchParams.set('type', 'movie');
  const languages = externalSubtitleLanguageCodesFor('subdl', input.filter);
  if (languages !== null) {
    url.searchParams.set('languages', languages.join(','));
  }
  url.searchParams.set('unpack', '1');
  url.searchParams.set('subs_per_page', '30');
  url.searchParams.set('api_key', input.apiKey.trim());
  return url.href;
}

export function buildOpenSubtitlesSearchUrl(input: {
  query: string;
  filter: string;
}): string {
  const url = new URL('https://api.opensubtitles.com/api/v1/subtitles');
  url.searchParams.set('query', input.query.trim());
  url.searchParams.set('type', 'movie');
  const languages = externalSubtitleLanguageCodesFor(
    'opensubtitles',
    input.filter,
  );
  if (languages !== null) {
    url.searchParams.set('languages', languages.join(','));
  }
  return url.href;
}

export function buildOpenSubtitlesDownloadUrl(): string {
  return 'https://api.opensubtitles.com/api/v1/download';
}

export function buildMySubsSearchUrl(query: string): string {
  const url = new URL('https://mysubs.org/api/v1/search');
  url.searchParams.set('q', query.trim());
  return url.href;
}

export function buildMySubsSubtitlesUrl(
  slug: string,
  languageCode?: string,
): string {
  const base = `https://mysubs.org/api/v1/titles/${encodeURIComponent(slug)}/subtitles`;
  if (languageCode === undefined || languageCode.trim().length === 0) {
    return base;
  }
  return `${base}?lang=${encodeURIComponent(languageCode.trim())}`;
}

export function buildCinemetaSearchUrl(query: string): string {
  return `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURIComponent(
    query.trim(),
  )}.json`;
}

export function buildOpenSubtitlesV3Url(imdbId: string): string {
  return `https://opensubtitles-v3.strem.io/subtitles/movie/${encodeURIComponent(
    imdbId.trim(),
  )}.json`;
}

// ---------------------------------------------------------------------------
// Normalized shapes
// ---------------------------------------------------------------------------

export type ExternalSubtitleResultFormat = 'srt' | 'vtt' | 'zip';

export type ExternalSubtitleSearchResult = {
  provider: ExternalSubtitleProviderId;
  /** Unique per provider result (e.g. `mysubs:10977`). */
  id: string;
  /** Release or file display name. */
  name: string;
  /** UI language code (e.g. `en`, `vi`, or `und` when unknown). */
  language: string;
  downloads: number | null;
  /** Direct file or ZIP URL (every provider except OpenSubtitles official). */
  url?: string;
  /** OpenSubtitles official `files[0].file_id` for POST /download. */
  fileId?: number;
  /** File name with an extension the shared parser understands. */
  fileName: string;
  format: ExternalSubtitleResultFormat;
};

export type ExternalSubtitleProviderErrorCode =
  | 'missing-key'
  | 'invalid-key'
  | 'quota'
  | 'rate-limit'
  | 'timeout'
  | 'network'
  | 'http'
  | 'bad-response'
  | 'no-imdb'
  | 'blocked-host'
  | 'no-download'
  | 'download-failed'
  | 'invalid-file'
  | 'too-large'
  | 'not-found';

export const EXTERNAL_SUBTITLE_PROVIDER_ERROR_COPY: Record<
  ExternalSubtitleProviderErrorCode,
  string
> = {
  'missing-key': 'Chưa có key.',
  'invalid-key': 'Key sai hoặc bị từ chối.',
  quota: 'Hết lượt tải hôm nay.',
  'rate-limit': 'Quá nhiều yêu cầu, thử lại sau.',
  timeout: 'Hết thời gian chờ.',
  network: 'Không kết nối được.',
  http: 'Nguồn báo lỗi.',
  'bad-response': 'Nguồn trả dữ liệu lạ.',
  'no-imdb': 'Không dò được IMDb.',
  'blocked-host': 'Link tải ngoài host cho phép.',
  'no-download': 'Không có link tải.',
  'download-failed': 'Không tải được file.',
  'invalid-file': 'File phụ đề hỏng hoặc sai định dạng.',
  'too-large': 'File phụ đề quá lớn.',
  'not-found': 'Không có kết quả.',
};

export function externalSubtitleProviderErrorCopy(code: unknown): string {
  if (
    typeof code === 'string' &&
    Object.prototype.hasOwnProperty.call(
      EXTERNAL_SUBTITLE_PROVIDER_ERROR_COPY,
      code,
    )
  ) {
    return EXTERNAL_SUBTITLE_PROVIDER_ERROR_COPY[
      code as ExternalSubtitleProviderErrorCode
    ];
  }
  return 'Có lỗi khi tải phụ đề. Thử lại.';
}

export type ExternalSubtitleProviderStatus =
  | { provider: ExternalSubtitleProviderId; state: 'ok'; count: number }
  | { provider: ExternalSubtitleProviderId; state: 'empty' }
  | { provider: ExternalSubtitleProviderId; state: 'missing-key' }
  | {
      provider: ExternalSubtitleProviderId;
      state: 'error';
      code: ExternalSubtitleProviderErrorCode;
    };

export function externalSubtitleProviderStatusCopy(
  status: ExternalSubtitleProviderStatus,
): string {
  switch (status.state) {
    case 'ok':
      return `${status.count} kết quả`;
    case 'empty':
      return 'Không có kết quả';
    case 'missing-key':
      return 'Chưa có key';
    case 'error':
      return externalSubtitleProviderErrorCopy(status.code);
  }
}

export type ExternalSubtitleSearchGroup = {
  provider: ExternalSubtitleProviderId;
  label: string;
  shortLabel: string;
  /** Only this provider's results, in the order returned. */
  results: ExternalSubtitleSearchResult[];
  status: ExternalSubtitleProviderStatus;
};

/**
 * Group one parallel search answer into one tab per provider, always all four
 * in fixed order (#288 owner tweak replacing the merged list). A provider with
 * results but a missing status still shows its count; otherwise it is empty.
 */
export function externalSubtitleSearchGroups(
  results: readonly ExternalSubtitleSearchResult[],
  statuses: readonly ExternalSubtitleProviderStatus[],
): ExternalSubtitleSearchGroup[] {
  return EXTERNAL_SUBTITLE_PROVIDERS.map((provider) => {
    const providerResults = results.filter(
      (result) => result.provider === provider,
    );
    const status: ExternalSubtitleProviderStatus =
      statuses.find((entry) => entry.provider === provider) ??
      (providerResults.length > 0
        ? { provider, state: 'ok', count: providerResults.length }
        : { provider, state: 'empty' });
    return {
      provider,
      label: EXTERNAL_SUBTITLE_PROVIDER_LABELS[provider],
      shortLabel: EXTERNAL_SUBTITLE_PROVIDER_SHORT_LABELS[provider],
      results: providerResults,
      status,
    };
  });
}

/** First tab with results, else the first provider tab (SubDL). */
export function initialExternalSubtitleSearchTab(
  groups: readonly ExternalSubtitleSearchGroup[],
): ExternalSubtitleProviderId {
  const withResults = groups.find(
    (group) => group.results.length > 0 && group.status.state === 'ok',
  );
  return (
    withResults?.provider ?? groups[0]?.provider ?? EXTERNAL_SUBTITLE_PROVIDERS[0]
  );
}

/** Compact second line of a provider tab: count or subtle problem word. */
export function externalSubtitleProviderTabIndicator(
  group: ExternalSubtitleSearchGroup,
): string {
  switch (group.status.state) {
    case 'ok':
      return String(group.results.length);
    case 'empty':
      return '0';
    case 'missing-key':
      return 'Thiếu key';
    case 'error':
      return 'Lỗi';
  }
}

/**
 * Tab selection for one search answer (#288 review): the default first tab
 * with results is picked once when the answer first renders and the learner's
 * manual tab choice always wins over later async updates.
 */
export type ExternalSubtitleSearchTabState = {
  chosen: ExternalSubtitleProviderId | null;
  defaultTab: ExternalSubtitleProviderId | null;
};

export function initialExternalSubtitleSearchTabState(
  groups: readonly ExternalSubtitleSearchGroup[],
): ExternalSubtitleSearchTabState {
  return {
    chosen: null,
    defaultTab: initialExternalSubtitleSearchTab(groups),
  };
}

export function chooseExternalSubtitleSearchTab(
  state: ExternalSubtitleSearchTabState,
  provider: ExternalSubtitleProviderId,
): ExternalSubtitleSearchTabState {
  return { ...state, chosen: provider };
}

export function currentExternalSubtitleSearchTab(
  state: ExternalSubtitleSearchTabState,
  groups: readonly ExternalSubtitleSearchGroup[],
): ExternalSubtitleProviderId {
  return (
    state.chosen ??
    state.defaultTab ??
    initialExternalSubtitleSearchTab(groups)
  );
}

export function formatExternalSubtitleDownloads(
  downloads: number | null,
): string | null {
  if (downloads === null || !Number.isFinite(downloads) || downloads < 0) {
    return null;
  }
  if (downloads >= 1_000_000) {
    return `${Math.round(downloads / 100_000) / 10}M tải`;
  }
  if (downloads >= 1_000) {
    return `${Math.round(downloads / 100) / 10}k tải`;
  }
  return `${Math.round(downloads)} tải`;
}

// ---------------------------------------------------------------------------
// Response parsing helpers
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return null;
}

function baseName(value: string): string {
  const normalized = value.replace(/\\/g, '/');
  return normalized.split('/').pop() ?? normalized;
}

function ensureExtension(
  name: string,
  format: ExternalSubtitleResultFormat,
): string {
  const clean = text(name);
  if (format === 'zip') {
    return /\.zip$/i.test(clean)
      ? clean
      : `${clean.length > 0 ? clean : 'subtitle'}.zip`;
  }
  if (/\.(srt|vtt)$/i.test(clean)) {
    return clean;
  }
  return `${clean.length > 0 ? clean : 'subtitle'}.${format}`;
}

/** File name handed to the shared parser; guarantees a usable extension. */
export function externalSubtitleDownloadFileName(
  result: Pick<ExternalSubtitleSearchResult, 'fileName' | 'format'>,
): string {
  const clean = baseName(text(result.fileName));
  if (clean.length === 0) {
    return result.format === 'zip' ? 'subtitle.zip' : `subtitle.${result.format}`;
  }
  return ensureExtension(clean, result.format);
}

function formatFromName(
  name: string,
  fallback: ExternalSubtitleResultFormat,
): ExternalSubtitleResultFormat {
  const lower = name.toLowerCase();
  if (lower.endsWith('.zip')) {
    return 'zip';
  }
  if (lower.endsWith('.vtt')) {
    return 'vtt';
  }
  if (lower.endsWith('.srt')) {
    return 'srt';
  }
  return fallback;
}

function languageMatches(
  language: string,
  filter: string,
): boolean {
  const allowed = externalSubtitleFilterUiCodes(filter);
  if (allowed === null) {
    return true;
  }
  if (language === 'und') {
    return true;
  }
  return allowed.includes(language);
}

function capResults<T>(results: T[]): T[] {
  return results.slice(0, EXTERNAL_SUBTITLE_MAX_RESULTS_PER_PROVIDER);
}

function normalizeTitleForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function titleMatchScore(
  candidate: string,
  query: string,
  year: number | null,
): number {
  const name = normalizeTitleForMatch(candidate);
  const wanted = normalizeTitleForMatch(query);
  if (name.length === 0 || wanted.length === 0) {
    return 0;
  }
  let score = 0;
  if (name === wanted) {
    score = 100;
  } else if (wanted.startsWith(name)) {
    score = 70;
  } else if (name.startsWith(wanted) && wanted.length >= 3) {
    score = 60;
  } else {
    const nameTokens = name.split(' ');
    const wantedTokens = wanted.split(' ');
    if (wantedTokens.every((token) => nameTokens.includes(token))) {
      score = 50;
    } else if (
      wantedTokens.some(
        (token) =>
          token.length >= 3 &&
          nameTokens.some(
            (candidateToken) =>
              candidateToken === token || candidateToken.startsWith(token),
          ),
      )
    ) {
      score = 40;
    }
  }
  if (score > 0 && year !== null && Number.isFinite(year)) {
    if (wanted.split(' ').includes(String(year))) {
      score += 10;
    }
  }
  return score;
}

// ---------------------------------------------------------------------------
// SubDL
// ---------------------------------------------------------------------------

export function parseSubdlSearchResponse(
  payload: unknown,
  filter: string,
): ExternalSubtitleSearchResult[] {
  if (!isRecord(payload)) {
    return [];
  }
  const subtitles = Array.isArray(payload.subtitles) ? payload.subtitles : [];
  const allowed = externalSubtitleFilterUiCodes(filter);
  const results: ExternalSubtitleSearchResult[] = [];

  for (const entry of subtitles) {
    if (!isRecord(entry)) {
      continue;
    }
    const entryLanguage = text(entry.language)
      ? externalSubtitleNormalizeLanguage('subdl', text(entry.language))
      : null;
    const downloads = finiteNumber(entry.downloads ?? entry.download_count);
    const unpack = Array.isArray(entry.unpack_files)
      ? entry.unpack_files
      : [];

    if (unpack.length > 0) {
      for (const file of unpack) {
        if (!isRecord(file)) {
          continue;
        }
        const language =
          (text(file.language)
            ? externalSubtitleNormalizeLanguage('subdl', text(file.language))
            : null) ?? entryLanguage;
        if (language === null || !languageMatches(language, filter)) {
          continue;
        }
        const url = normalizeExternalSubtitleProviderUrl(
          text(file.url),
          SUBDL_DOWNLOAD_BASE,
        );
        if (url === null) {
          continue;
        }
        const rawFormat = text(file.format).toLowerCase();
        const format: ExternalSubtitleResultFormat =
          rawFormat === 'vtt'
            ? 'vtt'
            : rawFormat === 'srt' || rawFormat === ''
              ? formatFromName(text(file.name), 'srt')
              : 'srt';
        if (format === 'zip') {
          continue;
        }
        const fileName = ensureExtension(
          baseName(text(file.name)) ||
            `${text(entry.release_name) || 'subtitle'}.${format}`,
          format,
        );
        const name =
          text(file.release_name) ||
          text(entry.release_name) ||
          baseName(text(file.name)) ||
          'SubDL';
        results.push({
          provider: 'subdl',
          id: `subdl:${url}`,
          name,
          language,
          downloads: finiteNumber(file.downloads) ?? downloads,
          url,
          fileName,
          format,
        });
      }
      continue;
    }

    let language = entryLanguage;
    if (language === null) {
      language =
        allowed !== null && allowed.length === 1 ? allowed[0]! : 'und';
    }
    if (!languageMatches(language, filter)) {
      continue;
    }
    const url = normalizeExternalSubtitleProviderUrl(
      text(entry.url),
      SUBDL_DOWNLOAD_BASE,
    );
    if (url === null) {
      continue;
    }
    const name =
      text(entry.release_name) || text(entry.name) || 'SubDL';
    const fileName = ensureExtension(
      baseName(text(entry.name)) || name,
      'zip',
    );
    results.push({
      provider: 'subdl',
      id: `subdl:${url}`,
      name,
      language,
      downloads,
      url,
      fileName,
      format: 'zip',
    });
  }
  return capResults(results);
}

// ---------------------------------------------------------------------------
// OpenSubtitles (official)
// ---------------------------------------------------------------------------

export function parseOpenSubtitlesSearchResponse(
  payload: unknown,
  filter: string,
): ExternalSubtitleSearchResult[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    return [];
  }
  const results: ExternalSubtitleSearchResult[] = [];
  for (const item of payload.data) {
    if (!isRecord(item)) {
      continue;
    }
    const attributes = isRecord(item.attributes) ? item.attributes : null;
    if (attributes === null) {
      continue;
    }
    const language = text(attributes.language)
      ? externalSubtitleNormalizeLanguage(
          'opensubtitles',
          text(attributes.language),
        )
      : null;
    if (language === null || !languageMatches(language, filter)) {
      continue;
    }
    const files = Array.isArray(attributes.files) ? attributes.files : [];
    const firstFile = files.find(isRecord);
    const fileId = firstFile ? finiteNumber(firstFile.file_id) : null;
    if (fileId === null || !Number.isInteger(fileId) || fileId <= 0) {
      continue;
    }
    const fileFileName = baseName(text(firstFile?.file_name));
    const release = text(attributes.release);
    const format = formatFromName(fileFileName, 'srt');
    if (format === 'zip') {
      continue;
    }
    const fileName = ensureExtension(
      fileFileName || `${release || `OpenSubtitles ${fileId}`}.${format}`,
      format,
    );
    results.push({
      provider: 'opensubtitles',
      id: `opensubtitles:${fileId}`,
      name: release || fileFileName || `OpenSubtitles #${fileId}`,
      language,
      downloads: finiteNumber(attributes.download_count),
      fileId,
      fileName,
      format,
    });
  }
  return capResults(results);
}

export function classifyOpenSubtitlesHttpError(input: {
  status: number;
  message?: string;
  remaining?: number;
}): ExternalSubtitleProviderErrorCode {
  if (input.status === 401 || input.status === 403) {
    return 'invalid-key';
  }
  if (input.status === 429) {
    return 'rate-limit';
  }
  if (input.status === 406) {
    const message = input.message ?? '';
    if (
      input.remaining === 0 ||
      /quota|allowed|exceeded|limit/i.test(message)
    ) {
      return 'quota';
    }
    return 'no-download';
  }
  if (input.status === 410) {
    return 'no-download';
  }
  return 'http';
}

// ---------------------------------------------------------------------------
// MySubs (keyless)
// ---------------------------------------------------------------------------

export type MySubsTitle = {
  slug: string;
  name: string;
  year: number | null;
};

export function parseMySubsSearchTitles(payload: unknown): MySubsTitle[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    return [];
  }
  const titles: MySubsTitle[] = [];
  for (const entry of payload.data) {
    if (!isRecord(entry)) {
      continue;
    }
    const slug = text(entry.slug);
    const name = text(entry.name);
    if (slug.length === 0 || name.length === 0) {
      continue;
    }
    titles.push({ slug, name, year: finiteNumber(entry.year) });
  }
  return titles;
}

export function pickMySubsTitle(
  payload: unknown,
  query: string,
): MySubsTitle | null {
  let best: { title: MySubsTitle; score: number } | null = null;
  for (const title of parseMySubsSearchTitles(payload)) {
    const score = titleMatchScore(title.name, query, title.year);
    if (score < 40) {
      continue;
    }
    if (best === null || score > best.score) {
      best = { title, score };
    }
  }
  return best?.title ?? null;
}

export function parseMySubsSubtitlesResponse(
  payload: unknown,
  filter: string,
): ExternalSubtitleSearchResult[] {
  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    return [];
  }
  const results: ExternalSubtitleSearchResult[] = [];
  for (const entry of payload.data) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = finiteNumber(entry.id);
    if (id === null) {
      continue;
    }
    const languageNode = isRecord(entry.language) ? entry.language : null;
    const language = languageNode && text(languageNode.code)
      ? externalSubtitleNormalizeLanguage('mysubs', text(languageNode.code))
      : null;
    if (language === null || !languageMatches(language, filter)) {
      continue;
    }
    const urls = isRecord(entry.urls) ? entry.urls : {};
    const file = isRecord(entry.file) ? entry.file : {};
    const declaredFormat = text(file.format).toLowerCase();
    const rawUrl =
      declaredFormat === 'vtt'
        ? text(urls.vtt) || text(urls.srt)
        : text(urls.srt) || text(urls.vtt);
    if (rawUrl.length === 0) {
      continue;
    }
    const url = normalizeExternalSubtitleProviderUrl(rawUrl);
    if (url === null) {
      continue;
    }
    const format: ExternalSubtitleResultFormat = url
      .toLowerCase()
      .endsWith('.vtt')
      ? 'vtt'
      : 'srt';
    const fileNameFromServer = baseName(text(file.name));
    const fileName = ensureExtension(
      fileNameFromServer || `mysubs-${Math.round(id)}.${format}`,
      fileNameFromServer.length > 0
        ? formatFromName(fileNameFromServer, format)
        : format,
    );
    const titleNode = isRecord(entry.title) ? entry.title : {};
    const titleName = text(titleNode.name);
    const titleYear = finiteNumber(titleNode.year);
    const name =
      titleName.length > 0
        ? `${titleName}${titleYear !== null ? ` (${Math.round(titleYear)})` : ''}`
        : fileNameFromServer || `MySubs #${Math.round(id)}`;
    results.push({
      provider: 'mysubs',
      id: `mysubs:${Math.round(id)}`,
      name,
      language,
      downloads: finiteNumber(entry.download_count),
      url,
      fileName,
      format: formatFromName(fileName, format),
    });
  }
  return capResults(results);
}

// ---------------------------------------------------------------------------
// Cinemeta + OpenSubtitles v3 (keyless Stremio addon)
// ---------------------------------------------------------------------------

export function pickCinemetaImdbId(
  payload: unknown,
  query: string,
): string | null {
  if (!isRecord(payload) || !Array.isArray(payload.metas)) {
    return null;
  }
  let best: { id: string; score: number } | null = null;
  for (const entry of payload.metas) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = text(entry.imdb_id) || text(entry.id);
    if (!/^tt\d+$/.test(id)) {
      continue;
    }
    const name = text(entry.name);
    const year = finiteNumber(entry.releaseInfo);
    const score = titleMatchScore(name, query, year);
    if (score < 40) {
      continue;
    }
    if (best === null || score > best.score) {
      best = { id, score };
    }
  }
  return best?.id ?? null;
}

export type OpenSubtitlesV3ParseResult = {
  results: ExternalSubtitleSearchResult[];
  /** Matching-language entries whose URL was outside the declared hosts. */
  blocked: number;
};

export function parseOpenSubtitlesV3Response(
  payload: unknown,
  filter: string,
): OpenSubtitlesV3ParseResult {
  if (!isRecord(payload) || !Array.isArray(payload.subtitles)) {
    return { results: [], blocked: 0 };
  }
  const results: ExternalSubtitleSearchResult[] = [];
  let blocked = 0;
  for (const entry of payload.subtitles) {
    if (!isRecord(entry)) {
      continue;
    }
    const language = text(entry.lang)
      ? externalSubtitleNormalizeLanguage(
          'opensubtitles-v3',
          text(entry.lang),
        )
      : null;
    if (language === null || !languageMatches(language, filter)) {
      continue;
    }
    const url = normalizeExternalSubtitleProviderUrl(text(entry.url));
    if (url === null) {
      blocked += 1;
      continue;
    }
    const subtitleFileName = baseName(text(entry.subtitleFileName));
    const format = formatFromName(subtitleFileName, 'srt');
    if (format === 'zip') {
      continue;
    }
    const fileName = ensureExtension(
      subtitleFileName || `opensubtitles-${text(entry.id) || 'file'}.${format}`,
      format,
    );
    const releaseName = text(entry.movieReleaseName);
    const name =
      releaseName ||
      subtitleFileName ||
      text(entry.releaseGroup) ||
      `OpenSubtitles v3 #${text(entry.id) || '?'}`;
    results.push({
      provider: 'opensubtitles-v3',
      id: `opensubtitles-v3:${text(entry.id) || url}`,
      name,
      language,
      downloads: null,
      url,
      fileName,
      format,
    });
  }
  return { results: capResults(results), blocked };
}

// ---------------------------------------------------------------------------
// Message contracts
// ---------------------------------------------------------------------------

export type ExternalSubtitleSearchRequest = {
  type: 'EXTERNAL_SUBTITLE_SEARCH';
  query: string;
  languageFilter: string;
};

export type ExternalSubtitleSearchResponse =
  | {
      ok: true;
      results: ExternalSubtitleSearchResult[];
      providers: ExternalSubtitleProviderStatus[];
    }
  | { ok: false; error: 'invalid-query' };

export type ExternalSubtitleDownloadRequest = {
  type: 'EXTERNAL_SUBTITLE_DOWNLOAD';
  result: ExternalSubtitleSearchResult;
};

export type ExternalSubtitleDownloadEntry = {
  name: string;
  text: string;
};

export type ExternalSubtitleDownloadResponse =
  | { ok: true; kind: 'track'; track: ExternalSubtitleTrack }
  | { ok: true; kind: 'choose'; entries: ExternalSubtitleDownloadEntry[] }
  | { ok: false; error: ExternalSubtitleProviderErrorCode };

export function isExternalSubtitleProviderId(
  value: unknown,
): value is ExternalSubtitleProviderId {
  return (
    typeof value === 'string' &&
    (EXTERNAL_SUBTITLE_PROVIDERS as readonly string[]).includes(value)
  );
}

export function isExternalSubtitleProviderErrorCode(
  value: unknown,
): value is ExternalSubtitleProviderErrorCode {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(
      EXTERNAL_SUBTITLE_PROVIDER_ERROR_COPY,
      value,
    )
  );
}

export function isExternalSubtitleSearchResult(
  value: unknown,
): value is ExternalSubtitleSearchResult {
  if (!isRecord(value)) {
    return false;
  }
  if (!isExternalSubtitleProviderId(value.provider)) {
    return false;
  }
  if (text(value.id).length === 0 || text(value.name).length === 0) {
    return false;
  }
  if (text(value.language).length === 0 || text(value.fileName).length === 0) {
    return false;
  }
  if (
    value.format !== 'srt' &&
    value.format !== 'vtt' &&
    value.format !== 'zip'
  ) {
    return false;
  }
  if (
    value.downloads !== null &&
    (typeof value.downloads !== 'number' ||
      !Number.isFinite(value.downloads) ||
      value.downloads < 0)
  ) {
    return false;
  }
  if (value.url !== undefined && text(value.url).length === 0) {
    return false;
  }
  if (
    value.fileId !== undefined &&
    (typeof value.fileId !== 'number' ||
      !Number.isInteger(value.fileId) ||
      value.fileId <= 0)
  ) {
    return false;
  }
  if (value.provider === 'opensubtitles') {
    return typeof value.fileId === 'number';
  }
  return typeof value.url === 'string' && value.url.length > 0;
}

export function isExternalSubtitleProviderStatus(
  value: unknown,
): value is ExternalSubtitleProviderStatus {
  if (!isRecord(value) || !isExternalSubtitleProviderId(value.provider)) {
    return false;
  }
  if (value.state === 'empty' || value.state === 'missing-key') {
    return true;
  }
  if (value.state === 'ok') {
    return (
      typeof value.count === 'number' &&
      Number.isInteger(value.count) &&
      value.count >= 0
    );
  }
  if (value.state === 'error') {
    return isExternalSubtitleProviderErrorCode(value.code);
  }
  return false;
}

export function isExternalSubtitleSearchRequest(
  value: unknown,
): value is ExternalSubtitleSearchRequest {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_SEARCH' &&
    typeof value.query === 'string' &&
    isExternalSubtitleLanguageFilter(value.languageFilter)
  );
}

export function isExternalSubtitleSearchResponse(
  value: unknown,
): value is ExternalSubtitleSearchResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === false) {
    return value.error === 'invalid-query';
  }
  if (value.ok !== true) {
    return false;
  }
  return (
    Array.isArray(value.results) &&
    value.results.every(isExternalSubtitleSearchResult) &&
    Array.isArray(value.providers) &&
    value.providers.every(isExternalSubtitleProviderStatus)
  );
}

export function isExternalSubtitleDownloadRequest(
  value: unknown,
): value is ExternalSubtitleDownloadRequest {
  return (
    isRecord(value) &&
    value.type === 'EXTERNAL_SUBTITLE_DOWNLOAD' &&
    isExternalSubtitleSearchResult(value.result)
  );
}

function isTrackLike(value: unknown): value is ExternalSubtitleTrack {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.name !== 'string' || value.name.length === 0) {
    return false;
  }
  if (!Array.isArray(value.cues)) {
    return false;
  }
  return value.cues.every(
    (cue) =>
      isRecord(cue) &&
      typeof cue.startMs === 'number' &&
      typeof cue.endMs === 'number' &&
      typeof cue.text === 'string',
  );
}

export function isExternalSubtitleDownloadResponse(
  value: unknown,
): value is ExternalSubtitleDownloadResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === false) {
    return isExternalSubtitleProviderErrorCode(value.error);
  }
  if (value.ok !== true) {
    return false;
  }
  if (value.kind === 'track') {
    return isTrackLike(value.track);
  }
  if (value.kind === 'choose') {
    return (
      Array.isArray(value.entries) &&
      value.entries.every(
        (entry) =>
          isRecord(entry) &&
          typeof entry.name === 'string' &&
          entry.name.length > 0 &&
          typeof entry.text === 'string',
      )
    );
  }
  return false;
}
